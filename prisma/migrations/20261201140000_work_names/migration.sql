-- Item 142: a work's other names get a "show on the page" switch, and the work gets a private list
-- of match spellings. Additive. Every existing other name stays, and none is shown.
ALTER TABLE "works" ADD COLUMN "shownOtherNames" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "matchSpellings" TEXT[] DEFAULT ARRAY[]::TEXT[];
