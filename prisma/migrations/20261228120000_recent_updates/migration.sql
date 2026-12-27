-- HSA-652: one row for each public fact that an applied change made, for the updates page.
-- Additive: a new enum and a new table. `scripts/fill-recent-updates.ts` fills in the changes
-- stored before this migration.

-- CreateEnum
CREATE TYPE "UpdateKind" AS ENUM ('NEW_DATE', 'NEW_SETLIST', 'SETLIST_CORRECTION', 'DATE_VENUE_CORRECTION', 'RECORDING_ADDED', 'START_TIME', 'WHO_PLAYED', 'SHOW_NOTES', 'SONG_CREDITS', 'SOURCES');

-- CreateTable
CREATE TABLE "recent_updates" (
    "id" SERIAL NOT NULL,
    "changesetId" INTEGER NOT NULL,
    "kind" "UpdateKind" NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL,
    "firstShowId" INTEGER,
    "showId" INTEGER,
    "line" TEXT,
    "namedIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recent_updates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "recent_updates_changedAt_idx" ON "recent_updates"("changedAt");

-- CreateIndex
CREATE INDEX "recent_updates_changesetId_idx" ON "recent_updates"("changesetId");

-- CreateIndex
CREATE INDEX "recent_updates_showId_idx" ON "recent_updates"("showId");

-- CreateIndex
CREATE INDEX "recent_updates_firstShowId_idx" ON "recent_updates"("firstShowId");

-- AddForeignKey
ALTER TABLE "recent_updates" ADD CONSTRAINT "recent_updates_changesetId_fkey" FOREIGN KEY ("changesetId") REFERENCES "changesets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
