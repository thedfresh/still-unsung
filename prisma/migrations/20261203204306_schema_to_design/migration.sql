-- The schema catches up with the design (architecture section 7). Before cutover: one step.

-- No containers (data-model item 148): a set is a flat list of segments. The parent column, its
-- check, its key and its index go; the index becomes set and sort key. No stored segment has a
-- parent (the check refused one).
ALTER TABLE "segments" DROP CONSTRAINT "segments_not_nested_check";
ALTER TABLE "segments" DROP CONSTRAINT "segments_parentId_fkey";
DROP INDEX "segments_setId_parentId_sortKey_idx";
ALTER TABLE "segments" DROP COLUMN "parentId";
CREATE INDEX "segments_setId_sortKey_idx" ON "segments"("setId", "sortKey");

-- Default singers have no band scope (item 121); no row uses the column.
ALTER TABLE "work_singers" DROP CONSTRAINT "work_singers_bandId_fkey";
ALTER TABLE "work_singers" DROP COLUMN "bandId";

-- Every record can have one page text (item 144): one text per entity row.
ALTER TABLE "entities" ADD COLUMN "pageText" TEXT;

-- Every show has a type (Q5). A show with none (the spurious shows) gets "Public performance".
-- The import and the seed spell the name with different case, so the match ignores case. The
-- type is made only when a show needs it and no such type exists.
INSERT INTO "show_types" ("name")
SELECT 'Public performance'
WHERE EXISTS (SELECT 1 FROM "shows" WHERE "showTypeId" IS NULL)
  AND NOT EXISTS (SELECT 1 FROM "show_types" WHERE lower("name") = 'public performance');
UPDATE "shows"
SET "showTypeId" = (SELECT id FROM "show_types" WHERE lower("name") = 'public performance' ORDER BY id LIMIT 1)
WHERE "showTypeId" IS NULL;
ALTER TABLE "shows" ALTER COLUMN "showTypeId" SET NOT NULL;
