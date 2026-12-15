-- HSA-549, item 194: the curator marks one name of a place as its main name. Additive: no stored
-- place has a mark, so every place keeps its latest name as the main name.
ALTER TABLE "places" ADD COLUMN "mainNameId" INTEGER;

CREATE INDEX "places_mainNameId_idx" ON "places"("mainNameId");

-- DEFERRABLE INITIALLY DEFERRED: a place points at its name and the name at its place, so a save
-- or an undo writes one of the two first. The key is checked at the end of the transaction.
-- Prisma cannot express "deferrable"; the schema declares the same key, so Prisma sees no drift.
-- Save rule 19 checks that the name is one of the place's own names.
ALTER TABLE "places" ADD CONSTRAINT "places_mainNameId_fkey" FOREIGN KEY ("mainNameId") REFERENCES "place_names"("id") ON DELETE NO ACTION ON UPDATE CASCADE DEFERRABLE INITIALLY DEFERRED;
