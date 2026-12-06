/**
 * The text the save trims on every path (HSA-344): a record's name, display name or title, a
 * note's text, a segment's portion note and summary (HSA-348), a singer's scope note (HSA-353), the page a version's
 * words are taken from (HSA-366) and a rendition's description (HSA-367). The editors trim them as
 * they build their edits; the edit checks
 * (`src/lib/validation/content.ts`) trim them again, so an MCP write stores the same text. A blank
 * that may be empty becomes none, as the editors' `orNull` does. Other text (words as heard, page
 * text) is kept as typed. Pure: no database.
 */

const NAME_FIELDS = new Set(["name", "displayName", "title"]);

/** True when the save trims this field of this record type. */
export function isTrimmedText(type: string, field: string): boolean {
  return (
    NAME_FIELDS.has(field) ||
    (type === "Note" && field === "body") ||
    (type === "Segment" && (field === "portionNote" || field === "summary")) ||
    (type === "VocalEntry" && field === "scopeNote") ||
    (type === "Version" && field === "wordsPlace") ||
    (type === "Rendition" && field === "description")
  );
}
