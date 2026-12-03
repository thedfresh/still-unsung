-- HSA-292: the counting rules move out of the database into code (`src/lib/data/counting/`: one
-- Prisma `where` per rule, in `where.ts`). Every count on the site now asks for the rows that pass
-- one of those rules, so the four counting views have no reader left. Dropped here, newest first:
--   work_show_facts, show_gap_facts, show_count_facts, segment_facts
-- No table changes, and no data changes.

DROP VIEW work_show_facts;
DROP VIEW show_gap_facts;
DROP VIEW show_count_facts;
DROP VIEW segment_facts;
