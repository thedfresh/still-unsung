-- HSA-644, item 216: a talk segment says whether the Complete view's Stage talk shows it. Additive:
-- one column, default false, so new talk starts not flagged.
ALTER TABLE "segments" ADD COLUMN "onShowPage" BOOLEAN NOT NULL DEFAULT false;

-- Every spoken segment that exists now starts flagged, so no page changes on the day of the
-- migration. That includes a spoken segment whose work is not counted (the page's `isTalk`).
-- `updatedAt` and `rev` stay, so an open edit or preview of a segment still saves.
UPDATE "segments" SET "onShowPage" = true WHERE "delivery" = 'SPOKEN';
