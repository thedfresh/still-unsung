import { modelInfo } from "@/lib/content-access";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { linkLossTail, type LinkLoss } from "@/lib/data/wording/record-delete";
import type { Part } from "./parts";
import { namesOf, type Named } from "./record-uses";

/**
 * What the delete of a catalogue record changes on other records, without blocking it (HSA-402).
 * Two kinds of record change, each named in the review with its link:
 *
 * - a link that has the deleted record at one end and another record at the other: a suite and its
 *   part, a source and a work, a version and the version its words are based on. The link goes
 *   with the delete; the other record loses it ("Song B loses its part Song A");
 * - a wikilink in a note or a page whose text names the record or one of its parts. The text keeps
 *   its words; the link stops working, and an Undo brings the record back to it.
 *
 * `gone` is every record the delete takes, the root too. A fixed number of queries.
 */

/** One link that goes: the other record, with its page, and what happens to it. */
export interface LinkLossLine {
  other: Named;
  /** What happens to the other record: `loses its part work "A"`. */
  tail: string;
}

/** The notes and pages whose wikilinks point at the record. */
export interface WikilinkLoss {
  notes: number;
  pages: number;
  /** Each note by the record it is on, each page by its name, with its page. */
  places: Named[];
}

export interface RecordLosses {
  links: LinkLossLine[];
  wikilinks: WikilinkLoss | null;
}

export const NO_LOSSES: RecordLosses = { links: [], wikilinks: null };

/** The two ends of each two-ended model, and the words of a link that loses its first or its second end. */
const TWO_ENDED: ReadonlyArray<{ model: string; first: string; second: string; whenFirstGoes: LinkLoss; whenSecondGoes: LinkLoss }> = [
  // The first end is the suite, the second its part.
  { model: "SuitePart", first: "suiteWorkId", second: "partWorkId", whenFirstGoes: "part-of-suite", whenSecondGoes: "suite-has-part" },
  // The first end is the source, the second the work: the other end reads the same either way.
  { model: "SourceWork", first: "sourceId", second: "workId", whenFirstGoes: "source-work", whenSecondGoes: "source-work" },
  // The first end is the version, the second the version its words are based on.
  { model: "VersionBasis", first: "versionId", second: "basedOnId", whenFirstGoes: "is-basis", whenSecondGoes: "has-basis" },
];

export async function recordLosses(tx: Tx, gone: readonly Pick<Part, "type" | "id">[]): Promise<RecordLosses> {
  const goneEntities = new Set(gone.filter((p) => modelInfo(p.type).entityKind).map((p) => p.id));
  const found: Array<{ otherId: number; mineId: number; loss: LinkLoss }> = [];
  for (const { model, first, second, whenFirstGoes, whenSecondGoes } of TWO_ENDED) {
    const ids = gone.filter((p) => p.type === model).map((p) => p.id);
    if (ids.length === 0) continue;
    const rows = await delegateOf(tx, model).findMany({ where: { id: { in: ids } }, select: { id: true, [first]: true, [second]: true }, orderBy: { id: "asc" } });
    for (const row of rows) {
      const a = row[first] as number;
      const b = row[second] as number;
      // A link between two records that both go changes no other record.
      if (goneEntities.has(a) && !goneEntities.has(b)) found.push({ otherId: b, mineId: a, loss: whenFirstGoes });
      else if (goneEntities.has(b) && !goneEntities.has(a)) found.push({ otherId: a, mineId: b, loss: whenSecondGoes });
    }
  }

  // Wikilinks: a backlink to a record that goes, from a note, a page or a record that stays.
  const goneNotes = new Set(gone.filter((p) => p.type === "Note").map((p) => p.id));
  const backlinks = goneEntities.size === 0 ? [] : await tx.backlink.findMany({ where: { toEntityId: { in: [...goneEntities] } }, orderBy: { id: "asc" }, select: { fromNoteId: true, fromGuidePageId: true, fromEntityId: true } });
  const noteIds = [...new Set(backlinks.map((b) => b.fromNoteId).filter((id): id is number => id !== null && !goneNotes.has(id)))];
  const attachments = noteIds.length === 0 ? [] : await tx.noteAttachment.findMany({ where: { noteId: { in: noteIds } }, orderBy: { id: "asc" }, select: { noteId: true, entityId: true } });
  // A note is named by the first record it is on that stays; a note with none goes with the delete.
  const noteAt = new Map<number, number>();
  for (const a of attachments) if (!goneEntities.has(a.entityId) && !noteAt.has(a.noteId)) noteAt.set(a.noteId, a.entityId);
  const pageIds = [...new Set(backlinks.flatMap((b) => [b.fromGuidePageId, b.fromEntityId]).filter((id): id is number => id !== null && !goneEntities.has(id)))];

  const names = await namesOf(tx, [...found.flatMap((f) => [f.otherId, f.mineId]), ...noteAt.values(), ...pageIds]);
  const links = found.map((f) => ({ other: names.get(f.otherId) ?? { name: `record ${f.otherId}`, href: null }, tail: linkLossTail(f.loss, names.get(f.mineId)?.name ?? `record ${f.mineId}`) }));

  const places: Named[] = [];
  const seen = new Set<string>();
  let notes = 0;
  let pages = 0;
  for (const b of backlinks) {
    const note = b.fromNoteId !== null && noteAt.has(b.fromNoteId) ? b.fromNoteId : null;
    const page = b.fromGuidePageId ?? b.fromEntityId;
    const key = note !== null ? `note:${note}` : page !== null && !goneEntities.has(page) ? `page:${page}` : null;
    if (key === null || seen.has(key)) continue;
    seen.add(key);
    if (note !== null) {
      notes += 1;
      const at = names.get(noteAt.get(note)!);
      places.push({ name: `note on ${at?.name ?? "a record"}`, href: at?.href ?? null });
    } else {
      pages += 1;
      places.push(names.get(page!) ?? { name: `page ${page}`, href: null });
    }
  }
  return { links, wikilinks: places.length === 0 ? null : { notes, pages, places } };
}
