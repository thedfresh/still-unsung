import { isUpdatable, modelInfo } from "@/lib/content-access";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";

/**
 * What hangs from a record, so a delete of the record takes it too (a delete
 * with parts). A part belongs to its owner and has no meaning without it: a set belongs to
 * its show, an instrument to its lineup entry. A record that only points at another record (a
 * segment that performs a work) is not a part: it blocks the delete, and the save says so.
 * One owner type has several fields; a field names the column that holds the owner's ID.
 */
export const PARTS: Readonly<Record<string, ReadonlyArray<readonly [model: string, field: string]>>> = {
  Show: [["Set", "showId"], ["BillEntry", "showId"], ["LineupEntry", "showId"], ["Recording", "showId"], ["ShowTapeWant", "showId"]],
  Set: [["Segment", "setId"], ["LineupEntry", "setId"]],
  Segment: [
    ["PortionEntry", "segmentId"],
    ["SegmentVariant", "segmentId"],
    ["VocalEntry", "segmentId"],
    ["LineupEntry", "segmentId"],
    ["Rendition", "segmentId"],
    ["Appearance", "segmentId"],
  ],
  PortionEntry: [["Rendition", "portionEntryId"]],
  LineupEntry: [["LineupInstrument", "lineupEntryId"]],
  Place: [["PlaceName", "placeId"]],
  Person: [["PersonInstrument", "personId"]],
  Band: [["LineupEntry", "bandId"], ["Period", "bandId"]],
  Work: [["Passage", "workId"], ["Version", "workId"], ["WorkSinger", "workId"], ["Credit", "workId"], ["SuitePart", "suiteWorkId"], ["SuitePart", "partWorkId"], ["SourceWork", "workId"]],
  Version: [["VersionBasis", "versionId"], ["VersionBasis", "basedOnId"], ["VersionPassage", "versionId"], ["Variant", "versionId"], ["Credit", "versionId"], ["SourceWork", "versionId"]],
  Variant: [["VariantPassage", "variantId"]],
  Passage: [["VersionPassage", "passageId"], ["VariantPassage", "passageId"], ["Credit", "passageId"]],
  Source: [["SourceCreator", "sourceId"], ["SourceWork", "sourceId"]],
};

/** What every shared record can have attached, by the model and the columns that hold its entity ID. */
const ATTACHMENTS: ReadonlyArray<readonly [model: string, fields: readonly string[]]> = [
  ["Citation", ["entityId"]],
  ["NoteAttachment", ["entityId"]],
  ["ExternalId", ["entityId"]],
  ["Reference", ["fromId", "toId"]],
];

/** A record that goes with its owner. `rev` is absent for a type with no version number. */
export interface Part {
  type: string;
  id: number;
  rev?: number;
}

export interface Root {
  type: string;
  id: number;
}

const keyOf = (type: string, id: number) => `${type}:${id}`;

interface Found extends Part {
  /** The roots whose delete takes this record. */
  roots: Set<string>;
}

/**
 * The parts of each root, all the way down: instruments of a lineup entry under a segment, the
 * citations and notes of every one. A fixed number of queries for each level of depth and each
 * owned model, whatever the number of roots. A note goes when every attachment of it goes. A
 * record can hang from several roots (a reference between two segments): it is listed under each.
 * The roots themselves are not in the lists. With `alone`, each list is what a delete of that one
 * root takes: a note that another root also uses stays. `keep` names records to leave out, with
 * everything below them.
 */
export async function collectParts(tx: Tx, roots: readonly Root[], { alone = false, keep = [] }: { alone?: boolean; keep?: readonly Root[] } = {}): Promise<Map<string, Part[]>> {
  const found = new Map<string, Found>();
  const rootKeys = new Set(roots.map((r) => keyOf(r.type, r.id)));
  // A record the caller keeps (it moves elsewhere first) is neither listed nor walked.
  const kept = new Set(keep.map((r) => keyOf(r.type, r.id)));
  let level: Array<{ type: string; id: number; roots: Set<string> }> = roots.map((r) => ({ ...r, roots: new Set([keyOf(r.type, r.id)]) }));
  const add = (type: string, row: Record<string, unknown>, from: Set<string>, next: typeof level) => {
    const id = row.id as number;
    const key = keyOf(type, id);
    if (rootKeys.has(key) || kept.has(key)) return;
    const known = found.get(key);
    if (known) {
      const grown = [...from].filter((r) => !known.roots.has(r));
      for (const r of grown) known.roots.add(r);
      // A new owner reaches the parts below it too.
      if (grown.length > 0) next.push({ type, id, roots: new Set(grown) });
      return;
    }
    found.set(key, { type, id, ...(isUpdatable(type) ? { rev: row.rev as number } : {}), roots: new Set(from) });
    next.push({ type, id, roots: new Set(from) });
  };
  while (level.length > 0) {
    const next: typeof level = [];
    const byType = new Map<string, typeof level>();
    for (const item of level) byType.set(item.type, [...(byType.get(item.type) ?? []), item]);
    for (const [type, items] of byType) {
      const owners = new Map<number, Set<string>>();
      for (const item of items) owners.set(item.id, new Set([...(owners.get(item.id) ?? []), ...item.roots]));
      const ids = [...owners.keys()];
      const lookups: Array<readonly [string, readonly string[]]> = [];
      for (const [model, field] of PARTS[type] ?? []) lookups.push([model, [field]]);
      if (modelInfo(type).entityKind) lookups.push(...ATTACHMENTS);
      for (const [model, fields] of lookups) {
        const rows = await delegateOf(tx, model).findMany({ where: { OR: fields.map((field) => ({ [field]: { in: ids } })) }, orderBy: { id: "asc" } });
        for (const row of rows) {
          // A row reaches the roots of every owner it points at.
          const from = new Set(fields.flatMap((field) => [...(owners.get(row[field] as number) ?? [])]));
          add(model, row, from, next);
        }
      }
    }
    level = next;
  }
  await addLonelyNotes(tx, found, alone);
  const out = new Map<string, Part[]>(roots.map((r) => [keyOf(r.type, r.id), []]));
  for (const part of found.values()) {
    for (const root of part.roots) out.get(root)?.push({ type: part.type, id: part.id, ...(part.rev === undefined ? {} : { rev: part.rev }) });
  }
  return out;
}

/** A note whose every attachment goes with the delete goes too: a note with no attachment breaks rule 20. */
async function addLonelyNotes(tx: Tx, found: Map<string, Found>, alone: boolean): Promise<void> {
  const gone = [...found.values()].filter((part) => part.type === "NoteAttachment");
  if (gone.length === 0) return;
  const attachments = await delegateOf(tx, "NoteAttachment").findMany({ where: { id: { in: gone.map((part) => part.id) } }, select: { id: true, noteId: true } });
  const noteIds = [...new Set(attachments.map((a) => a.noteId as number))];
  const notes = await tx.note.findMany({ where: { id: { in: noteIds } }, select: { id: true, rev: true, attachments: { select: { id: true } } } });
  for (const note of notes) {
    const roots = new Set<string>();
    let allGone = true;
    for (const attachment of note.attachments) {
      const part = found.get(keyOf("NoteAttachment", attachment.id));
      if (part) for (const r of part.roots) roots.add(r);
      else allGone = false;
    }
    // Alone, the note goes with a root only when no other root has an attachment of it.
    if (alone && roots.size > 1) allGone = false;
    if (allGone) found.set(keyOf("Note", note.id), { type: "Note", id: note.id, rev: note.rev, roots });
  }
}

/** The key of a root in the map `collectParts` returns. */
export const rootKey = keyOf;
