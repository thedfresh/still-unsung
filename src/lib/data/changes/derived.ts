import type { Row } from "@/lib/changes/labels";
import { usesEntityPublicFlag } from "@/lib/content-access";
import { rewriteBacklinks } from "@/lib/data/backlinks";
import type { Tx } from "@/lib/data/changes/rows";

/**
 * What the database drops when it deletes a record, and an undo must rebuild (item 130): the old
 * web addresses (their record is set to none) and the backlinks to the record (they cascade).
 * The delete's changeset item keeps it in `detail.derived`.
 */
export interface DerivedLinks {
  /** Paths of the `Address` rows that pointed at the record. */
  addresses: string[];
  /** The notes and guide pages whose text linked to the record. */
  backlinkNotes: number[];
  backlinkGuidePages: number[];
  /** The records whose page text linked to the record. Absent in an item stored before page text wrote backlinks. */
  backlinkEntities?: number[];
  /** For a merge: the loser's own path, which had no row until the merge made one. An undo removes it. */
  madeAddress?: string;
  /** For a merge: the survivor that the addresses now point at. An undo points them back. */
  mergedInto?: number;
  /** When the record's shared `entities` row was made (ISO text). The restore creates a new row; an undo sets this back. */
  entityCreatedAt?: string;
  /** For a deleted work: its display version, cleared so its versions could go. An undo sets it back. */
  displayVersionId?: number;
  /** For a deleted place: its main name (item 194), cleared so its names could go. An undo sets it back. */
  mainNameId?: number;
}

/** Read the addresses and backlinks of a record. Call it before the delete. */
export async function readDerived(tx: Tx, id: number): Promise<DerivedLinks | null> {
  const addresses = (await tx.address.findMany({ where: { entityId: id }, select: { path: true }, orderBy: { id: "asc" } })).map((a) => a.path);
  const backlinks = await tx.backlink.findMany({ where: { toEntityId: id }, select: { fromNoteId: true, fromGuidePageId: true, fromEntityId: true } });
  const backlinkNotes = [...new Set(backlinks.flatMap((b) => (b.fromNoteId === null ? [] : [b.fromNoteId])))];
  const backlinkGuidePages = [...new Set(backlinks.flatMap((b) => (b.fromGuidePageId === null ? [] : [b.fromGuidePageId])))];
  const backlinkEntities = [...new Set(backlinks.flatMap((b) => (b.fromEntityId === null ? [] : [b.fromEntityId])))];
  const entity = await tx.entity.findUnique({ where: { id }, select: { createdAt: true } });
  if (addresses.length === 0 && backlinkNotes.length === 0 && backlinkGuidePages.length === 0 && backlinkEntities.length === 0 && !entity) return null;
  return { addresses, backlinkNotes, backlinkGuidePages, backlinkEntities, ...(entity ? { entityCreatedAt: entity.createdAt.toISOString() } : {}) };
}

/** The `derived` part of a stored item's `detail`, or null. */
export function derivedOf(detail: unknown): DerivedLinks | null {
  if (detail === null || typeof detail !== "object") return null;
  const found = (detail as { derived?: Partial<DerivedLinks> }).derived;
  if (!found) return null;
  return {
    addresses: found.addresses ?? [],
    backlinkNotes: found.backlinkNotes ?? [],
    backlinkGuidePages: found.backlinkGuidePages ?? [],
    backlinkEntities: found.backlinkEntities ?? [],
    ...(found.mergedInto === undefined ? {} : { mergedInto: found.mergedInto }),
    ...(found.madeAddress === undefined ? {} : { madeAddress: found.madeAddress }),
    ...(found.entityCreatedAt === undefined ? {} : { entityCreatedAt: found.entityCreatedAt }),
    ...(found.displayVersionId === undefined ? {} : { displayVersionId: found.displayVersionId }),
    ...(found.mainNameId === undefined ? {} : { mainNameId: found.mainNameId }),
  };
}

/**
 * Items 52, 144: a note, guide page or page text keeps its backlinks in step with its text, in the
 * save's transaction. A record's page text is rewritten when the edit carries it.
 */
export async function syncBacklinks(tx: Tx, type: string, row: Row, carriesPageText: boolean): Promise<void> {
  const id = row.id as number;
  if (type === "Note") await rewriteBacklinks(tx, { fromNoteId: id }, String(row.body ?? ""));
  if (type === "GuidePage") await rewriteBacklinks(tx, { fromGuidePageId: id }, String(row.body ?? ""));
  if (carriesPageText && usesEntityPublicFlag(type)) await rewriteBacklinks(tx, { fromEntityId: id }, String(row.pageText ?? ""));
}

/** Rewrite the backlinks of these texts from their current body. A text that is gone is skipped. */
export async function rewriteTexts(tx: Tx, noteIds: number[], guidePageIds: number[], entityIds: number[] = []): Promise<void> {
  for (const entity of await tx.entity.findMany({ where: { id: { in: entityIds } }, select: { id: true, pageText: true } })) {
    await rewriteBacklinks(tx, { fromEntityId: entity.id }, entity.pageText ?? "");
  }
  for (const note of await tx.note.findMany({ where: { id: { in: noteIds } }, select: { id: true, body: true } })) {
    await rewriteBacklinks(tx, { fromNoteId: note.id }, note.body ?? "");
  }
  for (const page of await tx.guidePage.findMany({ where: { id: { in: guidePageIds } }, select: { id: true, body: true } })) {
    await rewriteBacklinks(tx, { fromGuidePageId: page.id }, page.body ?? "");
  }
}

/**
 * Re-point the old addresses of a restored record, and rebuild the backlinks to it. An address
 * that has a record again (it was taken meanwhile) stays as it is.
 */
export async function restoreDerived(tx: Tx, id: number, derived: DerivedLinks): Promise<void> {
  if (derived.entityCreatedAt !== undefined) await tx.entity.updateMany({ where: { id }, data: { createdAt: new Date(derived.entityCreatedAt) } });
  if (derived.addresses.length > 0) {
    // After a merge the addresses point at the survivor; after a plain delete, at nothing.
    await tx.address.updateMany({ where: { path: { in: derived.addresses }, entityId: derived.mergedInto ?? null }, data: { entityId: id } });
  }
  if (derived.madeAddress !== undefined) await tx.address.deleteMany({ where: { path: derived.madeAddress, entityId: derived.mergedInto ?? null } });
  // The versions are back by now: the work points at its display version again.
  if (derived.displayVersionId !== undefined) await tx.work.updateMany({ where: { id }, data: { displayVersionId: derived.displayVersionId } });
  // The names are back by now: the place points at its main name again.
  if (derived.mainNameId !== undefined) await tx.place.updateMany({ where: { id }, data: { mainNameId: derived.mainNameId } });
  await rewriteTexts(tx, derived.backlinkNotes, derived.backlinkGuidePages, derived.backlinkEntities ?? []);
}
