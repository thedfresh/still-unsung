-- HSA-636 (data-model item 201): a citation can name the source where we found its source
-- ("Garcia: An American Life, via JerryBase"). Additive: one nullable column, its link, its index
-- and two checks. Every stored row has no via source, so both checks hold and no row changes.
ALTER TABLE "citations" ADD COLUMN "viaSourceId" INTEGER;

CREATE INDEX "citations_viaSourceId_idx" ON "citations"("viaSourceId");

ALTER TABLE "citations" ADD CONSTRAINT "citations_viaSourceId_fkey" FOREIGN KEY ("viaSourceId") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A via source needs a source on the same citation, and is never that same source.
ALTER TABLE "citations" ADD CONSTRAINT "citations_via_needs_source_check" CHECK ("viaSourceId" IS NULL OR "sourceId" IS NOT NULL);
ALTER TABLE "citations" ADD CONSTRAINT "citations_via_not_source_check" CHECK ("viaSourceId" IS NULL OR "viaSourceId" <> "sourceId");
