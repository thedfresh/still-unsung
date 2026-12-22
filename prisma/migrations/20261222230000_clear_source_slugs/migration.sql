-- Of the sources, only an album has a page, so only an album has a slug (item 208). The sources
-- stored before that rule each got one: clear it. Data only, no schema change. Safe to run twice.
-- `updatedAt` and `rev` stay, so an open edit or preview of a source still saves.
UPDATE "sources" s
SET "slug" = NULL
WHERE s."slug" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "source_kinds" k WHERE k."id" = s."sourceKindId" AND k."name" = 'album'
  );
