-- HSA-291: the show order moves out of the database into code
-- (`src/lib/data/order/`: one `orderBy` builder, one comparator and the show index).
--
-- The three counting views that numbered shows by the view `show_order` lose their order columns:
-- `show_count_facts.ordinal`, `show_gap_facts.ordinal` and `.gapIndex`, and in `work_show_facts`
-- the columns `ordinal`, `gap`, `debut`, `lastPlay` and `firstHeard`. The counting module finds
-- the gap, the debut, the last play and the first heard from the one show order in code.
-- Then the view `show_order` is dropped. The rules of the counts do not change.
-- `sort_name` stays: the pickers and the match lists sort names in SQL before a limit.

DROP VIEW work_show_facts;
DROP VIEW show_gap_facts;
DROP VIEW show_count_facts;

-- One row per show, from the show's own columns only. `visible`: the show's own flag.
CREATE VIEW show_count_facts AS
WITH rule AS (
  SELECT sh.id, she."isPublic" AS visible,
    (sh.status NOT IN ('SPURIOUS', 'CANCELED') AND COALESCE(sht."includeInStats", true)
      AND NOT EXISTS (
        SELECT 1 FROM lineup_entries le JOIN people pe ON pe.id = le."personId"
        WHERE le."showId" = sh.id AND le.absent AND pe.key = 'robert-hunter'
      )) AS counts
  FROM shows sh
  JOIN entities she ON she.id = sh.id
  LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
)
SELECT r.id, r.visible, r.counts, (r.visible AND r.counts) AS "countedShow" FROM rule r;

-- One row per show, for the gaps. `inGaps`: a counted show with a counted play. The place of a show
-- among the shows in gaps is code now (`playIndex`).
CREATE VIEW show_gap_facts AS
WITH played AS (
  SELECT DISTINCT f."showId" FROM segment_facts f WHERE f."countedPublic"
)
SELECT c.id, (p."showId" IS NOT NULL) AS "hasPlay",
  (c."countedShow" AND p."showId" IS NOT NULL) AS "inGaps"
FROM show_count_facts c
LEFT JOIN played p ON p."showId" = c.id;

-- One row per work per show where the work appears. The columns are as before, except that the
-- order columns are gone: the debut, the last play, the first heard and the gap are code now.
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
  SELECT p.*, sf.visible AS "showVisible", sf.counts AS "showCounts",
    we."isPublic" AS "workVisible",
    (p.played AND sf."countedShow") AS "countedPlay",
    (p.heard AND sf."countedShow") AS "countedHeard"
  FROM per_show p
  JOIN show_count_facts sf ON sf.id = p."showId"
  JOIN entities we ON we.id = p."workId"
)
SELECT j."workId", j."showId", j."segmentId",
  j.played, j.heard, (j.heard AND NOT j.played) AS "fragmentOnly",
  j."workVisible", j."showVisible", j."showCounts", j."countedPlay", j."countedHeard",
  j."rawSegments"
FROM joined j;

-- The show order was a view, read by the views above and by raw SQL. It is code now.
DROP VIEW show_order;
