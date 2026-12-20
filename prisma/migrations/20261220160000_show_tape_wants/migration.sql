-- HSA-626: the curator's choice per show for "Tapes we're looking for". Additive: a new enum and
-- a new table. A show with no row is AUTOMATIC with no note, so no stored show changes.
CREATE TYPE "TapeWantChoice" AS ENUM ('AUTOMATIC', 'ALWAYS', 'NEVER');

CREATE TABLE "show_tape_wants" (
    "id" SERIAL NOT NULL,
    "showId" INTEGER NOT NULL,
    "choice" "TapeWantChoice" NOT NULL DEFAULT 'AUTOMATIC',
    "reason" TEXT,
    "note" TEXT,
    "rev" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "show_tape_wants_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "show_tape_wants_showId_key" ON "show_tape_wants"("showId");

ALTER TABLE "show_tape_wants" ADD CONSTRAINT "show_tape_wants_showId_fkey" FOREIGN KEY ("showId") REFERENCES "shows"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
