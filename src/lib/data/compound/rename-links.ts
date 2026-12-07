import { typeOfKind } from "@/lib/data/changes/describe";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { resolveWikilink, type BacklinkDb } from "@/lib/data/backlinks";
import { retargetWikilinks } from "@/lib/data/text/rewrite";
import { kindOfPrefix, type WikilinkKind } from "@/lib/wikilinks";

/**
 * A rename rewrites the wikilinks that name the old name (HSA-433). A wikilink names its target by
 * title or name, so without this step a rename leaves every link to the record dead.
 *
 * The step runs in the shared save, before the writes, and adds one update for each note, guide
 * page or page text that needs new words. The stored plan, the preview, the apply and the Undo
 * then hold name and links together: one Undo brings back both. It finds the texts from the
 * backlinks table (no scan of all text). It reads the type names from `PREFIX_KIND`, so an old
 * alias such as `musician:` or `album:` is covered. A link that has the old name but resolves to
 * another record (a shared name: the oldest record wins) stays as it is.
 */

/** The field that holds the name of each type whose name a wikilink uses, and the kind of link that names it. */
const NAME_FIELD: Readonly<Record<string, { field: string; kind: WikilinkKind }>> = {
  Work: { field: "title", kind: "work" },
  Source: { field: "title", kind: "source" },
  Person: { field: "name", kind: "person" },
  Band: { field: "name", kind: "band" },
  PlaceName: { field: "name", kind: "place" },
};

type RawEdit = Record<string, unknown>;
const isObject = (value: unknown): value is RawEdit => value !== null && typeof value === "object" && !Array.isArray(value);
const keyOf = (type: unknown, id: unknown) => `${String(type)}:${String(id)}`;

/** One text that holds links: where it is stored and its words. */
interface TextHolder {
  type: string;
  id: number;
  field: "body" | "pageText";
  text: string;
  rev: number | undefined;
}

export interface RenamedLinks {
  plan: unknown;
  /** Words for the review: how many notes and pages change, by the new name. */
  notes: string[];
}

/** Count words for the review line: "3 notes and 1 page". */
function countWords(notes: number, pages: number): string {
  const parts = [notes > 0 ? `${notes} ${notes === 1 ? "note" : "notes"}` : null, pages > 0 ? `${pages} ${pages === 1 ? "page" : "pages"}` : null].filter((p) => p !== null);
  return parts.join(" and ");
}

/** The text holders that link to a record, found from the backlinks. A holder the call deletes is left out. */
async function holdersOf(tx: Tx, entityId: number, deleted: ReadonlySet<string>): Promise<TextHolder[]> {
  const rows = await tx.backlink.findMany({ where: { toEntityId: entityId }, select: { fromNoteId: true, fromGuidePageId: true, fromEntityId: true } });
  const noteIds = [...new Set(rows.flatMap((r) => (r.fromNoteId === null ? [] : [r.fromNoteId])))];
  const pageIds = [...new Set(rows.flatMap((r) => (r.fromGuidePageId === null ? [] : [r.fromGuidePageId])))];
  const entityIds = [...new Set(rows.flatMap((r) => (r.fromEntityId === null ? [] : [r.fromEntityId])))];
  const holders: TextHolder[] = [];
  for (const note of await tx.note.findMany({ where: { id: { in: noteIds } }, select: { id: true, body: true, rev: true }, orderBy: { id: "asc" } })) {
    if (!deleted.has(keyOf("Note", note.id))) holders.push({ type: "Note", id: note.id, field: "body", text: note.body, rev: note.rev });
  }
  for (const page of await tx.guidePage.findMany({ where: { id: { in: pageIds } }, select: { id: true, body: true, rev: true }, orderBy: { id: "asc" } })) {
    if (!deleted.has(keyOf("GuidePage", page.id))) holders.push({ type: "GuidePage", id: page.id, field: "body", text: page.body, rev: page.rev });
  }
  for (const entity of await tx.entity.findMany({ where: { id: { in: entityIds } }, select: { id: true, kind: true, pageText: true }, orderBy: { id: "asc" } })) {
    const type = typeOfKind(entity.kind);
    if (type === null || entity.pageText === null || deleted.has(keyOf(type, entity.id))) continue;
    const row = await delegateOf(tx, type).findUnique({ where: { id: entity.id } });
    holders.push({ type, id: entity.id, field: "pageText", text: entity.pageText, rev: row && typeof row.rev === "number" ? row.rev : undefined });
  }
  return holders;
}

/**
 * Add the text updates that a rename needs to a list of edits. An edit that is not a rename passes
 * through. A text the call already updates gets the new words in that edit, so a record has one
 * update only. The list comes back as it was when no link changes.
 */
export async function rewriteRenamedLinks(tx: Tx, input: unknown): Promise<RenamedLinks> {
  if (!Array.isArray(input)) return { plan: input, notes: [] };
  const edits: unknown[] = [...input];
  const deleted = new Set(input.filter((e) => isObject(e) && e.op === "delete").map((e) => keyOf((e as RawEdit).type, (e as RawEdit).id)));
  const at = new Map<string, number>();
  input.forEach((e, i) => {
    if (isObject(e) && e.op === "update") at.set(keyOf(e.type, e.id), i);
  });
  const notes: string[] = [];
  let changed = false;

  for (const edit of input) {
    if (!isObject(edit) || edit.op !== "update" || typeof edit.type !== "string" || !Number.isInteger(edit.id) || !isObject(edit.fields)) continue;
    const named = Object.hasOwn(NAME_FIELD, edit.type) ? NAME_FIELD[edit.type] : null;
    const newName = named ? edit.fields[named.field] : undefined;
    if (!named || typeof newName !== "string") continue;
    const row = await delegateOf(tx, edit.type).findUnique({ where: { id: edit.id as number } });
    const oldName = row?.[named.field];
    // A change of case only still resolves: the lookup ignores case.
    if (!row || typeof oldName !== "string" || oldName.trim().toLowerCase() === newName.trim().toLowerCase()) continue;
    // A place name is one name of a place; its links resolve to the place.
    const entityId = edit.type === "PlaceName" ? (row.placeId as number) : (edit.id as number);
    const holders = await holdersOf(tx, entityId, deleted);
    let noteCount = 0;
    let pageCount = 0;
    for (const holder of holders) {
      const index = at.get(keyOf(holder.type, holder.id));
      const existing = index === undefined ? null : (edits[index] as RawEdit);
      const existingFields = existing && isObject(existing.fields) ? existing.fields : null;
      // A text the call also writes: rewrite those new words, not the stored ones.
      const current = existingFields && typeof existingFields[holder.field] === "string" ? (existingFields[holder.field] as string) : holder.text;
      const matches = new Map<string, boolean>();
      // A link names the record when it has a type of this kind, the old name, and resolves to this record now.
      const links = [...current.matchAll(/\[\[([^[\]\n]+)\]\]/g)];
      for (const link of links) {
        const inner = link[1];
        const head = (inner.search(/(?<!\\)\|/) === -1 ? inner : inner.slice(0, inner.search(/(?<!\\)\|/))).trim();
        const target = head.split("#")[0].slice(head.indexOf(":") + 1).trim();
        const prefix = head.includes(":") ? head.slice(0, head.indexOf(":")).trim().toLowerCase() : null;
        if (prefix === null || kindOfPrefix(prefix) !== named.kind || target.toLowerCase() !== oldName.trim().toLowerCase()) continue;
        matches.set(link[0], (await resolveWikilink(tx as unknown as BacklinkDb, { kind: named.kind, target })) === entityId);
      }
      const next = retargetWikilinks(current, (link) => (link.prefix !== null && kindOfPrefix(link.prefix) === named.kind && matches.get(link.raw) === true ? newName.trim() : null));
      if (next === current) continue;
      changed = true;
      if (holder.type === "Note") noteCount += 1;
      else pageCount += 1;
      if (existing && existingFields) {
        edits[index!] = { ...existing, fields: { ...existingFields, [holder.field]: next } };
      } else {
        at.set(keyOf(holder.type, holder.id), edits.length);
        edits.push({ op: "update", type: holder.type, id: holder.id, ...(holder.rev === undefined ? {} : { rev: holder.rev }), fields: { [holder.field]: next } });
      }
    }
    if (noteCount + pageCount > 0) notes.push(`${countWords(noteCount, pageCount)} link${noteCount + pageCount === 1 ? "s" : ""} to the new name "${newName.trim()}": the save rewrites ${noteCount + pageCount === 1 ? "its" : "their"} wikilinks.`);
  }
  return { plan: changed ? edits : input, notes };
}
