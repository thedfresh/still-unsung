-- HSA-279 review: the song key of `segment_facts` named the work whatever its visibility. Two
-- segments of one private work on a public show shared a number, the second "continued", so a
-- reader could learn that two hidden rows were the same work. A song is now keyed by its work only
-- when the work is public; otherwise each segment is its own song. The columns are unchanged, so
-- the views on top of this one keep working. (The migration of HSA-265 is already on main.)
CREATE OR REPLACE VIEW segment_facts AS
WITH RECURSIVE tree(id, path) AS (
  SELECT sg.id, sg."sortKey" COLLATE "C" FROM segments sg WHERE sg."parentId" IS NULL
  UNION ALL
  SELECT c.id, (t.path || chr(1) || c."sortKey") COLLATE "C" FROM tree t JOIN segments c ON c."parentId" = t.id
),
base AS (
  SELECT sg.id, st."showId", sg."setId", st.position AS "setPosition", t.path, sg."parentId", sg."workId",
    sg.extent,
    COALESCE(sg.delivery, w."defaultDelivery", 'SUNG') AS delivery,
    stt."includeInStats" AS "setCounts",
    COALESCE(wk."tickedByDefault", true) AS "workKindCounts",
    EXISTS (
      SELECT 1 FROM segments c JOIN segment_visibility cv ON cv.id = c.id WHERE c."parentId" = sg.id AND cv."isPublic"
    ) AS "isContainer",
    sv."isPublic" AS visible,
    COALESCE(rw."isPublic", false) AS "workPublic"
  FROM segments sg
  JOIN tree t ON t.id = sg.id
  JOIN sets st ON st.id = sg."setId"
  JOIN set_types stt ON stt.id = st."setTypeId"
  JOIN segment_visibility sv ON sv.id = sg.id
  LEFT JOIN works w ON w.id = sg."workId"
  LEFT JOIN record_visibility rw ON rw.id = sg."workId"
  LEFT JOIN work_kinds wk ON wk.id = w."workKindId"
),
kinds AS (
  SELECT b.*,
    (b.delivery = 'SPOKEN' AND (b."workId" IS NULL OR NOT b."workKindCounts")) AS "isTalk",
    (b.delivery = 'RECORDING_PLAYED') AS "isRecordingPlayed"
  FROM base b
),
songs AS (
  SELECT k.*,
    (NOT k."isTalk" AND NOT k."isRecordingPlayed" AND NOT k."isContainer" AND k."workKindCounts") AS "songLike"
  FROM kinds k
),
facts AS (
  SELECT s.*,
    (s."songLike" AND s."setCounts" AND s.extent IN ('COMPLETE', 'PARTIAL')) AS counted,
    (s."songLike" AND s."setCounts" AND s.extent IN ('FRAGMENT', 'ABORTED')) AS fragment,
    CASE WHEN s."workPublic" THEN 'w' || s."workId" ELSE 's' || s.id END AS "songKey"
  FROM songs s
),
located AS (
  SELECT f.*, (f.counted AND f.visible) AS "countedPublic" FROM facts f
),
firsts AS (
  SELECT f.id, f."showId", f."songKey", f."setPosition", f."setId", f.path,
    row_number() OVER (PARTITION BY f."showId", f."songKey" ORDER BY f."setPosition", f."setId", f.path, f.id) = 1 AS first
  FROM located f WHERE f."countedPublic"
),
numbers AS (
  SELECT x."showId", x."songKey",
    (row_number() OVER (PARTITION BY x."showId" ORDER BY x."setPosition", x."setId", x.path, x.id))::int AS "songNumber"
  FROM firsts x WHERE x.first
)
SELECT f.id, f."showId", f."setId", f."setPosition", f.path, f."parentId", f."workId", f.extent, f.delivery,
  f."setCounts", f."isTalk", f."isContainer", f."isRecordingPlayed", f."workKindCounts", f."songLike",
  f.counted, f.fragment, f.visible, f."countedPublic",
  n."songNumber",
  COALESCE(x.first, false) AS "takesNumber"
FROM located f
LEFT JOIN firsts x ON x.id = f.id
LEFT JOIN numbers n ON n."showId" = f."showId" AND n."songKey" = f."songKey" AND x.id IS NOT NULL;
