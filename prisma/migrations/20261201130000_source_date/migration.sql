-- Item 141: a source has a release or publication date in the shared date shape. Additive.
ALTER TABLE "sources" ADD COLUMN "dateYear" INTEGER,
ADD COLUMN "dateMonth" INTEGER,
ADD COLUMN "dateDay" INTEGER,
ADD COLUMN "dateEndYear" INTEGER,
ADD COLUMN "dateEndMonth" INTEGER,
ADD COLUMN "dateEndDay" INTEGER,
ADD COLUMN "dateAsWritten" TEXT,
ADD COLUMN "dateCertainty" "Certainty" NOT NULL DEFAULT 'CONFIRMED';
