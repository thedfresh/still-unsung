-- HSA-344: a new band is not one of Hunter's own bands unless the save says so. Every write path
-- (the show editor, the band editor, the MCP tools) now gets the same default. Stored bands keep
-- their value: only the column default changes. The legacy import sets the field on every band.
ALTER TABLE "bands" ALTER COLUMN "isHunterBand" SET DEFAULT false;
