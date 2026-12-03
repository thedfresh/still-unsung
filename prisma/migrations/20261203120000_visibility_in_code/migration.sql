-- HSA-290: the visibility rule moves out of the database into code
-- (`src/lib/data/visibility/rules.ts`: one table, read by `visibleWhere` and `visibleSql`).
--
-- Dropped here (the visibility views and functions of `20261202120000_record_visibility`):
--   views      record_visibility, set_visibility, segment_visibility, lineup_entry_visibility
--   functions  record_parent_is_public(integer, "EntityKind"), segment_chain_is_public(integer)
-- Nothing else is dropped: the show order (`show_order`, `sort_name`) stays.
--
-- The four counting views of `20261202150000_counting_facts` read the visibility views, so Postgres
-- refuses to drop those while the counting views exist. The migration drops the counting views, then
-- the visibility views, then makes the counting views again with the same columns and the same
-- rules. They no longer call a visibility view: a show, a work and a reference follow their own
-- flag (`entities."isPublic"`), and a segment is public when its own flag, its set's and its show's
-- are public. There are no containers (data-model item 148), so the migration also adds a check
-- that no segment has a parent, and `segment_facts` no longer walks a segment chain. A later ticket
-- drops the `parentId` column. The counting views are dropped in a later ticket (the design's section 7); this
-- copy of the rule lives only until then.

-- No segment has a parent (item 148). The database now refuses one, so no rule has to walk a chain.
ALTER TABLE "segments" ADD CONSTRAINT "segments_no_parent_check" CHECK ("parentId" IS NULL);

DROP VIEW work_show_facts;
DROP VIEW show_gap_facts;
DROP VIEW show_count_facts;
DROP VIEW segment_facts;

DROP VIEW lineup_entry_visibility;
DROP VIEW record_visibility;
DROP FUNCTION record_parent_is_public(integer, "EntityKind");
DROP VIEW segment_visibility;
DROP VIEW set_visibility;
DROP FUNCTION segment_chain_is_public(integer);

-- One row per segment. See `20261202150000_counting_facts` for what each column means.
--   visible   the segment, its set and its show are public.
--   isContainer is always false: no segment has a parent.
CREATE VIEW segment_facts AS
WITH base AS (
  SELECT sg.id, st."showId", sg."setId", st.position AS "setPosition", (sg."sortKey" COLLATE "C") AS path, sg."parentId", sg."workId",
    sg.extent,
    COALESCE(sg.delivery, w."defaultDelivery", 'SUNG') AS delivery,
    stt."includeInStats" AS "setCounts",
    COALESCE(wk."tickedByDefault", true) AS "workKindCounts",
    false AS "isContainer",
    (e."isPublic" AND se."isPublic" AND she."isPublic") AS visible
  FROM segments sg
  JOIN entities e ON e.id = sg.id
  JOIN sets st ON st.id = sg."setId"
  JOIN entities se ON se.id = st.id
  JOIN entities she ON she.id = st."showId"
  JOIN set_types stt ON stt.id = st."setTypeId"
  LEFT JOIN works w ON w.id = sg."workId"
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
    COALESCE('w' || s."workId", 's' || s.id) AS "songKey"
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

-- One row per show, from the show's own columns only. `visible`: the show's own flag.
CREATE VIEW show_count_facts AS
WITH rule AS (
  SELECT sh.id, so.ordinal, she."isPublic" AS visible,
    (sh.status NOT IN ('SPURIOUS', 'CANCELED') AND COALESCE(sht."includeInStats", true)
      AND NOT EXISTS (
        SELECT 1 FROM lineup_entries le JOIN people pe ON pe.id = le."personId"
        WHERE le."showId" = sh.id AND le.absent AND pe.key = 'robert-hunter'
      )) AS counts
  FROM shows sh
  JOIN show_order so ON so.id = sh.id
  JOIN entities she ON she.id = sh.id
  LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
)
SELECT r.id, r.ordinal, r.visible, r.counts, (r.visible AND r.counts) AS "countedShow" FROM rule r;

-- One row per show, for the gaps: unchanged.
CREATE VIEW show_gap_facts AS
WITH played AS (
  SELECT DISTINCT f."showId" FROM segment_facts f WHERE f."countedPublic"
),
shows_in AS (
  SELECT c.id, c.ordinal, c."countedShow", (p."showId" IS NOT NULL) AS "hasPlay"
  FROM show_count_facts c
  LEFT JOIN played p ON p."showId" = c.id
)
SELECT s.id, s.ordinal, s."hasPlay",
  (s."countedShow" AND s."hasPlay") AS "inGaps",
  CASE WHEN s."countedShow" AND s."hasPlay"
    THEN (row_number() OVER (PARTITION BY (s."countedShow" AND s."hasPlay") ORDER BY s.ordinal))::int
  END AS "gapIndex"
FROM shows_in s;

-- One row per work per show: unchanged, except that a reference and a work follow their own flag.
CREATE VIEW work_show_facts AS
WITH appearances AS (
  SELECT f."workId", f."showId", f.id AS "segmentId", f."setPosition", f.path,
    f."countedPublic" AS played,
    (f.counted OR f.fragment) AND f.visible AS heard,
    true AS "isSegment"
  FROM segment_facts f
  WHERE f."workId" IS NOT NULL
  UNION ALL
  SELECT r."toId", f."showId", f.id, f."setPosition", f.path,
    false,
    f."setCounts" AND f.visible AND re."isPublic",
    false
  FROM "references" r
  JOIN reference_kinds rk ON rk.id = r."referenceKindId" AND rk."ruleKey" = 'quotes'
  JOIN works w ON w.id = r."toId"
  JOIN segment_facts f ON f.id = r."fromId"
  JOIN entities re ON re.id = r.id
),
per_show AS (
  SELECT a."workId", a."showId",
    bool_or(a.played) AS played,
    bool_or(a.heard) AS heard,
    COALESCE(
      (array_agg(a."segmentId" ORDER BY a."setPosition", a.path, a."segmentId") FILTER (WHERE a.played))[1],
      (array_agg(a."segmentId" ORDER BY a."setPosition", a.path, a."segmentId") FILTER (WHERE a.heard))[1]
    ) AS "segmentId",
    (count(*) FILTER (WHERE a."isSegment"))::int AS "rawSegments"
  FROM appearances a
  GROUP BY a."workId", a."showId"
),
joined AS (
  SELECT p.*, sf.ordinal, sf.visible AS "showVisible", sf.counts AS "showCounts", sg."gapIndex",
    we."isPublic" AS "workVisible",
    (p.played AND sf."countedShow") AS "countedPlay",
    (p.heard AND sf."countedShow") AS "countedHeard"
  FROM per_show p
  JOIN show_count_facts sf ON sf.id = p."showId"
  JOIN show_gap_facts sg ON sg.id = p."showId"
  JOIN entities we ON we.id = p."workId"
),
plays AS (
  SELECT j."workId", j."showId",
    (j."gapIndex" - lag(j."gapIndex") OVER w - 1)::int AS gap,
    row_number() OVER w = 1 AS debut,
    row_number() OVER (PARTITION BY j."workId" ORDER BY j.ordinal DESC) = 1 AS "lastPlay"
  FROM joined j
  WHERE j."countedPlay"
  WINDOW w AS (PARTITION BY j."workId" ORDER BY j.ordinal)
),
first_heard AS (
  SELECT DISTINCT ON (j."workId") j."workId", j."showId"
  FROM joined j WHERE j."countedHeard"
  ORDER BY j."workId", j.ordinal
)
SELECT j."workId", j."showId", j.ordinal, j."segmentId",
  j.played, j.heard, (j.heard AND NOT j.played) AS "fragmentOnly",
  j."workVisible", j."showVisible", j."showCounts", j."countedPlay", j."countedHeard",
  pl.gap,
  COALESCE(pl.debut, false) AS debut,
  COALESCE(pl."lastPlay", false) AS "lastPlay",
  (fh."showId" IS NOT NULL) AS "firstHeard",
  j."rawSegments"
FROM joined j
LEFT JOIN plays pl ON pl."workId" = j."workId" AND pl."showId" = j."showId"
LEFT JOIN first_heard fh ON fh."workId" = j."workId" AND fh."showId" = j."showId";
