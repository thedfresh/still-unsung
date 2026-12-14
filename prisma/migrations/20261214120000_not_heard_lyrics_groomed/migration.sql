-- HSA-529: item 190, a passage sung but not heard; item 192, the curator's "lyrics groomed" mark.
-- Additive: every stored portion entry is heard, and no stored work is groomed yet.
ALTER TABLE "portion_entries" ADD COLUMN "notHeard" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "works" ADD COLUMN "lyricsGroomed" BOOLEAN NOT NULL DEFAULT false;
