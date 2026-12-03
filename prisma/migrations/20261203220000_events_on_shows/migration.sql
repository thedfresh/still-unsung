-- No show groups: an event is a name and a kind on the show (data-model items 145a, 147). Every
-- bill row belongs to a show. Before cutover: one step.

-- The kind list becomes the list of event kinds (a plain rename keeps its rows and IDs).
ALTER TABLE "show_group_kinds" RENAME TO "event_kinds";
ALTER TABLE "event_kinds" RENAME CONSTRAINT "show_group_kinds_pkey" TO "event_kinds_pkey";
ALTER INDEX "show_group_kinds_name_key" RENAME TO "event_kinds_name_key";
ALTER SEQUENCE "show_group_kinds_id_seq" RENAME TO "event_kinds_id_seq";

ALTER TABLE "shows" ADD COLUMN "eventName" TEXT, ADD COLUMN "eventKindId" INTEGER;
ALTER TABLE "shows" ADD CONSTRAINT "shows_eventKindId_fkey" FOREIGN KEY ("eventKindId") REFERENCES "event_kinds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Each group's name and kind go onto its member shows. A show has one event name: a show in
-- two groups takes a public group first, then the group made first, and the migration says so.
DO $$
DECLARE
  several integer;
BEGIN
  SELECT count(*) INTO several FROM (SELECT "showId" FROM "show_group_members" GROUP BY "showId" HAVING count(*) > 1) t;
  IF several > 0 THEN
    RAISE NOTICE '% show(s) in more than one show group keep one event name only.', several;
  END IF;
END $$;

UPDATE "shows" s
SET "eventName" = picked."name", "eventKindId" = picked."showGroupKindId"
FROM (
  SELECT DISTINCT ON (m."showId") m."showId", g."name", g."showGroupKindId"
  FROM "show_group_members" m
  JOIN "show_groups" g ON g."id" = m."showGroupId"
  JOIN "entities" e ON e."id" = g."id"
  ORDER BY m."showId", e."isPublic" DESC, g."id"
) picked
WHERE picked."showId" = s."id";

-- A group's bill goes onto its show when the group has one show. The rows follow the rows the
-- show already has. The bill of a group with several shows belongs to no one show.
ALTER TABLE "bill_entries" DROP CONSTRAINT "bill_entries_one_parent_check";
UPDATE "bill_entries" b
SET "showId" = one."showId",
    "showGroupId" = NULL,
    "position" = b."position" + coalesce((SELECT max(o."position") FROM "bill_entries" o WHERE o."showId" = one."showId"), 0)
FROM (
  SELECT "showGroupId", min("showId") AS "showId"
  FROM "show_group_members"
  GROUP BY "showGroupId"
  HAVING count(*) = 1
) one
WHERE b."showGroupId" = one."showGroupId";

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "bill_entries" WHERE "showId" IS NULL) THEN
    RAISE EXCEPTION 'A bill row belongs to a show group with no show or several shows: move it to a show by hand first.';
  END IF;
END $$;

-- The groups and their members go, with their entity rows. A link or attachment to one stops
-- the migration instead of being lost.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "entities" e
    WHERE e."kind" IN ('SHOW_GROUP', 'SHOW_GROUP_MEMBER')
      AND (EXISTS (SELECT 1 FROM "references" r WHERE r."fromId" = e."id" OR r."toId" = e."id")
        OR EXISTS (SELECT 1 FROM "citations" c WHERE c."entityId" = e."id")
        OR EXISTS (SELECT 1 FROM "note_attachments" n WHERE n."entityId" = e."id")
        OR EXISTS (SELECT 1 FROM "external_ids" x WHERE x."entityId" = e."id"))
  ) THEN
    RAISE EXCEPTION 'A reference, citation, note or external ID points at a show group: move it first.';
  END IF;
END $$;

ALTER TABLE "bill_entries" DROP CONSTRAINT "bill_entries_showGroupId_fkey";
DROP INDEX "bill_entries_showGroupId_idx";
ALTER TABLE "bill_entries" DROP COLUMN "showGroupId";
ALTER TABLE "bill_entries" ALTER COLUMN "showId" SET NOT NULL;

DROP TABLE "show_group_members";
DROP TABLE "show_groups";
-- An old address of a group keeps its path and points at nothing (the address rule answers 410).
DELETE FROM "entities" WHERE "kind" IN ('SHOW_GROUP', 'SHOW_GROUP_MEMBER');

-- The kinds no show uses and the design drops (architecture section 7). They can be added back.
DELETE FROM "event_kinds" k
WHERE k."name" IN ('tour', 'run', 'residency', 'benefit series')
  AND NOT EXISTS (SELECT 1 FROM "shows" s WHERE s."eventKindId" = k."id");

-- The two entity kinds go.
CREATE TYPE "EntityKind_new" AS ENUM ('SHOW', 'SET', 'SEGMENT', 'PORTION_ENTRY', 'SEGMENT_VARIANT', 'VOCAL_ENTRY', 'LINEUP_ENTRY', 'BILL_ENTRY', 'PERIOD', 'RECORDING', 'PLACE', 'PLACE_NAME', 'BAND', 'PERSON', 'WORK', 'WORK_SINGER', 'CREDIT', 'SUITE_PART', 'PASSAGE', 'VERSION', 'VERSION_BASIS', 'VERSION_PASSAGE', 'VARIANT', 'VARIANT_PASSAGE', 'RENDITION', 'APPEARANCE', 'REFERENCE', 'SUBJECT', 'SOURCE', 'SOURCE_WORK', 'GUIDE_PAGE');
ALTER TABLE "entities" ALTER COLUMN "kind" TYPE "EntityKind_new" USING ("kind"::text::"EntityKind_new");
ALTER TYPE "EntityKind" RENAME TO "EntityKind_old";
ALTER TYPE "EntityKind_new" RENAME TO "EntityKind";
DROP TYPE "EntityKind_old";
