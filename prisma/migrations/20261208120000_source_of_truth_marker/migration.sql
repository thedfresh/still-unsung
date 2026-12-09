-- The source-of-truth marker (HSA-429): one row says this database is the source of truth. The
-- legacy import refuses a database that holds it. The check keeps the table to one row.
CREATE TABLE "source_of_truth_marker" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "setAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "source_of_truth_marker_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "source_of_truth_marker_one_row_check" CHECK ("id" = 1)
);
