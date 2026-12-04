-- A record's page text (item 144) writes backlinks, like a note or a guide page. Additive.
ALTER TABLE "backlinks" ADD COLUMN "fromEntityId" INTEGER;

ALTER TABLE "backlinks" ADD CONSTRAINT "backlinks_fromEntityId_fkey"
  FOREIGN KEY ("fromEntityId") REFERENCES "entities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "backlinks_fromEntityId_idx" ON "backlinks"("fromEntityId");

ALTER TABLE "backlinks" DROP CONSTRAINT "backlinks_one_from_check";
ALTER TABLE "backlinks" ADD CONSTRAINT "backlinks_one_from_check"
  CHECK (num_nonnulls("fromNoteId", "fromGuidePageId", "fromEntityId") = 1);
