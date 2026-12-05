-- HSA-366: where a version's words are taken from: a book at a page, or Hunter's performances.
-- Additive: three nullable columns on versions, so every stored version reads "not known".
-- Save rule 27 holds the pairs (a book names its source; performances name no source or page).

-- CreateEnum
CREATE TYPE "WordsFrom" AS ENUM ('BOOK', 'PERFORMANCES');

-- AlterTable
ALTER TABLE "versions" ADD COLUMN     "wordsFrom" "WordsFrom",
ADD COLUMN     "wordsPlace" TEXT,
ADD COLUMN     "wordsSourceId" INTEGER;

-- CreateIndex
CREATE INDEX "versions_wordsSourceId_idx" ON "versions"("wordsSourceId");

-- AddForeignKey
ALTER TABLE "versions" ADD CONSTRAINT "versions_wordsSourceId_fkey" FOREIGN KEY ("wordsSourceId") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
