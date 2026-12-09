-- Distinct set positions (save rule 9), segment sort keys (rule 11) and bill positions (rule 16)
-- are held by the database too (HSA-460). Two saves at once can both pass the save rule's read;
-- the database now refuses the second. DEFERRABLE INITIALLY DEFERRED: a save may move rows past
-- each other, and the check runs at the end of the save. Prisma cannot express "deferrable", so
-- the schema declares a plain @@unique with the same name and this SQL makes it deferrable.

-- Stop with a clear message when stored data already breaks a rule. Fix it first, then deploy again.
DO $$
DECLARE
  broken text;
BEGIN
  SELECT string_agg(format('show %s, position %s', "showId", "position"), '; ') INTO broken FROM (
    SELECT "showId", "position" FROM "sets" GROUP BY "showId", "position" HAVING count(*) > 1 LIMIT 20) s;
  IF broken IS NOT NULL THEN
    RAISE EXCEPTION 'Rule 9 is broken in stored data: two sets share a position (%). Give each set its own position, then run the migration again.', broken;
  END IF;

  SELECT string_agg(format('set %s, sort key %s', "setId", "sortKey"), '; ') INTO broken FROM (
    SELECT "setId", "sortKey" FROM "segments" GROUP BY "setId", "sortKey" HAVING count(*) > 1 LIMIT 20) s;
  IF broken IS NOT NULL THEN
    RAISE EXCEPTION 'Rule 11 is broken in stored data: two segments share a sort key (%). Give each segment its own sort key, then run the migration again.', broken;
  END IF;

  SELECT string_agg(format('show %s, position %s', "showId", "position"), '; ') INTO broken FROM (
    SELECT "showId", "position" FROM "bill_entries" GROUP BY "showId", "position" HAVING count(*) > 1 LIMIT 20) s;
  IF broken IS NOT NULL THEN
    RAISE EXCEPTION 'Rule 16 is broken in stored data: two bill rows share a position (%). Give each bill row its own position, then run the migration again.', broken;
  END IF;
END $$;

DROP INDEX "sets_showId_position_idx";
ALTER TABLE "sets" ADD CONSTRAINT "sets_showId_position_key" UNIQUE ("showId", "position") DEFERRABLE INITIALLY DEFERRED;

DROP INDEX "segments_setId_sortKey_idx";
ALTER TABLE "segments" ADD CONSTRAINT "segments_setId_sortKey_key" UNIQUE ("setId", "sortKey") DEFERRABLE INITIALLY DEFERRED;

-- The unique key's index also serves a lookup by show, so the plain show index goes.
DROP INDEX "bill_entries_showId_idx";
ALTER TABLE "bill_entries" ADD CONSTRAINT "bill_entries_showId_position_key" UNIQUE ("showId", "position") DEFERRABLE INITIALLY DEFERRED;
