-- HSA-269: the one visibility definition. A record is public when its own `entities` flag is
-- true and the record it sits inside is public too. The app reads it only through
-- `src/lib/data/visibility/`: the Prisma view model `RecordVisibility` (`record_visibility`) and,
-- in raw SQL over many sets, segments or lineup entries, `set_visibility`, `segment_visibility`
-- and `lineup_entry_visibility`.
--
-- Parents (the show tree and the place names):
--   a set            -> its show
--   a segment        -> its set (so its show), and every segment it sits inside
--   a portion entry, a segment variant, a vocal entry, a rendition -> its segment
--   a lineup entry   -> its show, set or segment, when it has one
--   a bill entry     -> its show, when it has one
--   a place name     -> its place
-- Every other record follows its own flag. Links to other records (a segment's work, a lineup
-- entry's person or band) are references, not parents: a reader checks them on their own.
--
-- Speed: the set and segment views are plain joins, so a query over the whole archive reads them
-- as one set. `record_visibility` calls a function for the kinds with a parent, so a Prisma read
-- that joins it once per relation (many times in one query) stays small to plan. The functions
-- are PL/pgSQL so that the planner never inlines them.

-- True when the segment and every segment above it have a public flag. One primary-key lookup
-- per step; the step limit stops a loop, should one ever exist.
CREATE FUNCTION segment_chain_is_public(segment_id integer) RETURNS boolean
LANGUAGE plpgsql STABLE PARALLEL SAFE AS $$
DECLARE
  current_id integer := segment_id;
  flag boolean;
  next_id integer;
  steps integer := 0;
BEGIN
  WHILE current_id IS NOT NULL AND steps < 100 LOOP
    SELECT e."isPublic", s."parentId" INTO flag, next_id
    FROM segments s JOIN entities e ON e.id = s.id WHERE s.id = current_id;
    IF NOT COALESCE(flag, false) THEN
      RETURN false;
    END IF;
    current_id := next_id;
    steps := steps + 1;
  END LOOP;
  RETURN true;
END
$$;

-- A set: its own flag and its show's.
CREATE VIEW set_visibility AS
SELECT st.id, e."isPublic" AND she."isPublic" AS "isPublic"
FROM sets st
JOIN entities e ON e.id = st.id
JOIN entities she ON she.id = st."showId";

-- A segment: its own flag, its set's (so its show's), and every segment above it.
CREATE VIEW segment_visibility AS
SELECT sg.id,
  e."isPublic" AND sv."isPublic" AND (sg."parentId" IS NULL OR segment_chain_is_public(sg."parentId")) AS "isPublic"
FROM segments sg
JOIN entities e ON e.id = sg.id
JOIN set_visibility sv ON sv.id = sg."setId";

-- A lineup entry: its own flag, and its show, set or segment when it has one.
CREATE VIEW lineup_entry_visibility AS
SELECT le.id,
  e."isPublic" AND COALESCE(she."isPublic", true) AND COALESCE(stv."isPublic", true) AND COALESCE(sgv."isPublic", true)
    AS "isPublic"
FROM lineup_entries le
JOIN entities e ON e.id = le.id
LEFT JOIN entities she ON she.id = le."showId"
LEFT JOIN set_visibility stv ON stv.id = le."setId"
LEFT JOIN segment_visibility sgv ON sgv.id = le."segmentId";

-- Whether the record that a record of `record_kind` sits inside is public (true for a kind with
-- no parent). One small query per kind, so each keeps one cached plan.
CREATE FUNCTION record_parent_is_public(record_id integer, record_kind "EntityKind") RETURNS boolean
LANGUAGE plpgsql STABLE PARALLEL SAFE AS $$
DECLARE
  shown boolean;
BEGIN
  CASE record_kind
    WHEN 'SET' THEN
      SELECT v."isPublic" INTO shown FROM set_visibility v WHERE v.id = record_id;
    WHEN 'SEGMENT' THEN
      SELECT v."isPublic" INTO shown FROM segment_visibility v WHERE v.id = record_id;
    WHEN 'PORTION_ENTRY' THEN
      SELECT v."isPublic" INTO shown FROM portion_entries x JOIN segment_visibility v ON v.id = x."segmentId" WHERE x.id = record_id;
    WHEN 'SEGMENT_VARIANT' THEN
      SELECT v."isPublic" INTO shown FROM segment_variants x JOIN segment_visibility v ON v.id = x."segmentId" WHERE x.id = record_id;
    WHEN 'VOCAL_ENTRY' THEN
      SELECT v."isPublic" INTO shown FROM vocal_entries x JOIN segment_visibility v ON v.id = x."segmentId" WHERE x.id = record_id;
    WHEN 'RENDITION' THEN
      SELECT v."isPublic" INTO shown FROM renditions x JOIN segment_visibility v ON v.id = x."segmentId" WHERE x.id = record_id;
    WHEN 'LINEUP_ENTRY' THEN
      SELECT v."isPublic" INTO shown FROM lineup_entry_visibility v WHERE v.id = record_id;
    WHEN 'BILL_ENTRY' THEN
      SELECT COALESCE(she."isPublic", true) INTO shown
      FROM bill_entries be LEFT JOIN entities she ON she.id = be."showId" WHERE be.id = record_id;
    WHEN 'PLACE_NAME' THEN
      SELECT pe."isPublic" INTO shown FROM place_names pn JOIN entities pe ON pe.id = pn."placeId" WHERE pn.id = record_id;
    ELSE
      shown := true;
  END CASE;
  RETURN COALESCE(shown, false);
END
$$;

-- Every record: its own flag, and its parent's for the kinds above.
CREATE VIEW record_visibility AS
SELECT e.id, e.kind,
  e."isPublic" AND (
    e.kind NOT IN ('SET', 'SEGMENT', 'PORTION_ENTRY', 'SEGMENT_VARIANT', 'VOCAL_ENTRY', 'RENDITION',
                   'LINEUP_ENTRY', 'BILL_ENTRY', 'PLACE_NAME')
    OR record_parent_is_public(e.id, e.kind)
  ) AS "isPublic"
FROM entities e;
