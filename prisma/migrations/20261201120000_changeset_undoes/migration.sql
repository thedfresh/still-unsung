-- AlterTable
ALTER TABLE "changesets" ADD COLUMN     "undoesId" INTEGER;

-- CreateIndex
CREATE INDEX "changesets_undoesId_idx" ON "changesets"("undoesId");
