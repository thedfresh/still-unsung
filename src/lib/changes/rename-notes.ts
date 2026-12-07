import type { Row } from "@/lib/changes/labels";
import { wikilinksOf } from "@/lib/data/text/rewrite";
import { kindOfPrefix, type WikilinkKind } from "@/lib/wikilinks";

/**
 * The review line of a rename that rewrites wikilinks (HSA-433), derived from the items of a
 * change. The preview, the stored proposals and the Changes page all hold the items, so they all
 * show the same line. No database: only the items.
 */

/** The field that holds the name of each type whose name a wikilink uses, and the kind of link that names it. */
export const NAME_FIELD: Readonly<Record<string, { field: string; kind: WikilinkKind }>> = {
  Work: { field: "title", kind: "work" },
  Source: { field: "title", kind: "source" },
  Person: { field: "name", kind: "person" },
  Band: { field: "name", kind: "band" },
  PlaceName: { field: "name", kind: "place" },
};

/** The item fields this module reads. */
interface Item {
  op: string;
  type: string;
  before: Row | null;
  after: Row | null;
}

const lower = (text: string) => text.trim().toLowerCase();

/** True when the text has a link of this kind to this name. */
function linksTo(text: unknown, kind: WikilinkKind, name: string): boolean {
  if (typeof text !== "string") return false;
  return wikilinksOf(text).some((link) => link.prefix !== null && kindOfPrefix(link.prefix) === kind && lower(link.target) === lower(name));
}

/** Count words for the review line: "3 notes and 1 page". */
function countWords(notes: number, pages: number): string {
  const parts = [notes > 0 ? `${notes} ${notes === 1 ? "note" : "notes"}` : null, pages > 0 ? `${pages} ${pages === 1 ? "page" : "pages"}` : null].filter((p) => p !== null);
  return parts.join(" and ");
}

/**
 * One line for each rename in the items that moved wikilinks: "1 note and 2 pages link to the new
 * name "New Tune": the save rewrites their wikilinks." A note, a guide page or a page text counts
 * when it had a link to the old name before and has one to the new name after.
 */
export function renameNotesOf(items: readonly Item[]): string[] {
  const notes: string[] = [];
  for (const item of items) {
    const named = item.op === "update" && Object.hasOwn(NAME_FIELD, item.type) ? NAME_FIELD[item.type] : null;
    const oldName = named ? item.before?.[named.field] : undefined;
    const newName = named ? item.after?.[named.field] : undefined;
    if (!named || typeof oldName !== "string" || typeof newName !== "string" || lower(oldName) === lower(newName)) continue;
    let noteCount = 0;
    let pageCount = 0;
    for (const other of items) {
      if (other.op !== "update" || !other.before || !other.after) continue;
      const field = other.type === "Note" || other.type === "GuidePage" ? "body" : "pageText";
      if (!linksTo(other.before[field], named.kind, oldName) || !linksTo(other.after[field], named.kind, newName)) continue;
      if (other.type === "Note") noteCount += 1;
      else pageCount += 1;
    }
    const total = noteCount + pageCount;
    if (total > 0) notes.push(`${countWords(noteCount, pageCount)} ${total === 1 ? "links" : "link"} to the new name "${newName.trim()}": the save rewrites ${total === 1 ? "its" : "their"} wikilinks.`);
  }
  return notes;
}
