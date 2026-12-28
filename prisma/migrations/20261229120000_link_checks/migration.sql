-- HSA-657: the result of the link-rot check, one row for each outside address. Additive.
CREATE TYPE "LinkOutcome" AS ENUM ('OK', 'GONE', 'MOVED', 'REFUSED', 'TEMPORARY', 'SKIPPED');

CREATE TABLE "link_checks" (
    "id" SERIAL NOT NULL,
    "url" TEXT NOT NULL,
    "outcome" "LinkOutcome" NOT NULL,
    "httpStatus" INTEGER,
    "movedTo" TEXT,
    "failedRuns" INTEGER NOT NULL DEFAULT 0,
    "firstFailedAt" TIMESTAMP(3),
    "checkedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "link_checks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "link_checks_url_key" ON "link_checks"("url");
