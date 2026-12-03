-- No containers (data-model item 148, HSA-294): a set is a flat list of segments. The setlist code
-- no longer reads a parent, so the database refuses one. The column stays until a later ticket
-- (D11) drops it. Before cutover there is no live traffic; no stored segment has a parent.
ALTER TABLE "segments" ADD CONSTRAINT "segments_not_nested_check" CHECK ("parentId" IS NULL);
