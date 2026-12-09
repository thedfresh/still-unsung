-- HSA-465: a recording's source text, the recommended flag and the show player flag.
-- Additive: the new columns are empty or false for every stored recording.
ALTER TABLE "recordings" ADD COLUMN "source" TEXT;
ALTER TABLE "recordings" ADD COLUMN "recommended" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "recordings" ADD COLUMN "showPlayer" BOOLEAN NOT NULL DEFAULT false;
