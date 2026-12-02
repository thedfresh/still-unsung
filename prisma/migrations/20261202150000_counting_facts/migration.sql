-- HSA-265: the facts about each performance, in one place. Every count is named once on top of
-- them, in `src/lib/data/counting/`. Four views, each on the ones before:
--   segment_facts      one row per segment: counted or not, fragment, public, its song number;
--   show_count_facts   one row per show, no segment read: is it public, does it count. The light
--                      view: the band, place and people counts read only this one;
--   show_gap_facts     one row per show, on the two above: does it go into gaps, and its place there;
--   work_show_facts    one row per work per show: played, heard, gap, debut, first heard.
-- They read the visibility views (`20261202120000_record_visibility`) and the show order
-- (`show_order`); they never decide either rule again.
--
-- The rules still open in HSA-29 keep today's behaviour here:
--   TODO HSA-29: a guest appearance (a set of another band) counts in gaps like any other show.
--   TODO HSA-29: a "probable" segment (`playedCertainty`) counts like a confirmed one.
--   TODO HSA-29: a spoken segment of a counted work (a recited song) counts; only talk does not.
--
-- The gap rule (owner, 2026-12-02; it is how the old site worked): a gap counts only the shows with
-- a known setlist. A show is in gaps when it is public, counts and has at least one counted public
-- segment. A show with no setlist, a show with only talk and a show with only a fragment of another
-- song are skipped by every gap, though they count as shows in the show counts.
--
-- Speed: the views run over the whole archive (tens of thousands of segments). A gap needs every
-- show, so a filter on one work or one show still reads the whole set once per query.

-- One row per segment.
--   counted   a song-like segment, complete or partial, in a set whose type counts. Song-like: not
--             talk, not a container (a segment with a public segment inside it: when its parts are all
--             hidden, the page shows it as a song, so it is a song here), not a recording played on
--             air (item 107), and of a work kind that counts by default (item 94).
--   fragment  a song-like segment in a counting set that is a fragment (a tease) or aborted.
--   visible   public by the visibility rule (`segment_visibility`): the segment, its set, its show
--             and every segment above it are public. Named apart from the rule's own `isPublic`.
--   countedPublic  counted and visible: the one test of "a performance in a public count".
--   songNumber  the show page's number: one per work per show, for the counted public segments, in
--             set and tree order. A segment with no work (an unknown song) has a number of its own.
--   takesNumber  the first counted public segment of its work in the show: the others continue it.
-- A segment's place in its show is the set position, the set (two sets may share a position), then the path of sort keys from the top
-- (`sortKey` compares as bytes; chr(1) sorts before every key character, so a parent comes before
-- its children and the children before the next sibling).
CREATE VIEW segment_facts AS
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
    sv."isPublic" AS visible
  FROM segments sg
  JOIN tree t ON t.id = sg.id
  JOIN sets st ON st.id = sg."setId"
  JOIN set_types stt ON stt.id = st."setTypeId"
  JOIN segment_visibility sv ON sv.id = sg.id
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

-- One row per show, from the show's own columns only: no segment is read, so this view is cheap.
--   visible     the show is public (`record_visibility`).
--   counts      the show took place or may have (not canceled or spurious), its show type counts
--               (item 30; a studio session does not), and Hunter did not miss it (item 127: a
--               show-level lineup entry marked absent for the person with the key "robert-hunter"
--               keeps the show out of every count; the show stays public).
--   countedShow visible and counts: the one "counted show" rule of the band, place and people counts.
CREATE VIEW show_count_facts AS
WITH rule AS (
  SELECT sh.id, so.ordinal, rv."isPublic" AS visible,
    (sh.status NOT IN ('SPURIOUS', 'CANCELED') AND COALESCE(sht."includeInStats", true)
      AND NOT EXISTS (
        SELECT 1 FROM lineup_entries le JOIN people pe ON pe.id = le."personId"
        WHERE le."showId" = sh.id AND le.absent AND pe.key = 'robert-hunter'
      )) AS counts
  FROM shows sh
  JOIN show_order so ON so.id = sh.id
  JOIN record_visibility rv ON rv.id = sh.id
  LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
)
SELECT r.id, r.ordinal, r.visible, r.counts, (r.visible AND r.counts) AS "countedShow" FROM rule r;

-- One row per show, for the gaps: reads the segments, so only the song counts use it.
--   hasPlay   at least one counted public segment.
--   inGaps    a counted show that has a counted play: the gap rule above.
--   gapIndex  the place of the show among the shows in gaps (1 for the first); null for the others.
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

-- One row per work per show where the work appears: as the work of a segment, or quoted by a
-- segment (a public reference of the kind whose `ruleKey` is "quotes", from a segment in a counting
-- set; item 80). A later appearance in the same show is never a new row.
--   workVisible    the work is public. A public count reads only these rows (the module applies it);
--                  the admin's raw count ignores it.
--   showVisible    the show is public.
--   played         a counted public segment of the work.
--   heard          played, or a public fragment, tease or quote of it.
--   fragmentOnly   heard, not played.
--   countedPlay    played, at a public show that counts: a performance in every public count.
--   countedHeard   heard, at a public show that counts.
--   gap            for a counted play: the shows in gaps since the work's previous counted play;
--                  null for the debut and for every other row.
--   debut, lastPlay  the first and the last counted play of the work.
--   firstHeard     the first counted hearing: a fragment years before the debut is one.
--   segmentId      the first counted public segment (played), else the first public appearance.
--   rawSegments    every segment of the work in the show, public or not, of any extent: the admin's
--                  raw count. Quotes are not segments of the work.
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
    f."setCounts" AND f.visible AND rv."isPublic",
    false
  FROM "references" r
  JOIN reference_kinds rk ON rk.id = r."referenceKindId" AND rk."ruleKey" = 'quotes'
  JOIN works w ON w.id = r."toId"
  JOIN segment_facts f ON f.id = r."fromId"
  JOIN record_visibility rv ON rv.id = r.id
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
    rw."isPublic" AS "workVisible",
    (p.played AND sf."countedShow") AS "countedPlay",
    (p.heard AND sf."countedShow") AS "countedHeard"
  FROM per_show p
  JOIN show_count_facts sf ON sf.id = p."showId"
  JOIN show_gap_facts sg ON sg.id = p."showId"
  JOIN record_visibility rw ON rw.id = p."workId"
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
