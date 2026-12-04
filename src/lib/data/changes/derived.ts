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
  /** For a merge: the survivor that the addresses now point at. An undo points them back. */
  mergedInto?: number;
}

/** Read the addresses and backlinks of a record. Call it before the delete. */
export async function readDerived(tx: Tx, id: number): Promise<DerivedLinks | null> {
  const addresses = (await tx.address.findMany({ where: { entityId: id }, select: { path: true }, orderBy: { id: "asc" } })).map((a) => a.path);
  const backlinks = await tx.backlink.findMany({ where: { toEntityId: id }, select: { fromNoteId: true, fromGuidePageId: true } });
  const backlinkNotes = [...new Set(backlinks.flatMap((b) => (b.fromNoteId === null ? [] : [b.fromNoteId])))];
  const backlinkGuidePages = [...new Set(backlinks.flatMap((b) => (b.fromGuidePageId === null ? [] : [b.fromGuidePageId])))];
  if (addresses.length === 0 && backlinkNotes.length === 0 && backlinkGuidePages.length === 0) return null;
  return { addresses, backlinkNotes, backlinkGuidePages };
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
    ...(found.mergedInto === undefined ? {} : { mergedInto: found.mergedInto }),
  };
}

/** Rewrite the backlinks of these texts from their current body. A text that is gone is skipped. */
export async function rewriteTexts(tx: Tx, noteIds: number[], guidePageIds: number[]): Promise<void> {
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
  if (derived.addresses.length > 0) {
    // After a merge the addresses point at the survivor; after a plain delete, at nothing.
    await tx.address.updateMany({ where: { path: { in: derived.addresses }, entityId: derived.mergedInto ?? null }, data: { entityId: id } });
  }
  await rewriteTexts(tx, derived.backlinkNotes, derived.backlinkGuidePages);
}
