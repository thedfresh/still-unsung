import { baseSlugOf, followSlug } from "@/lib/data/addresses/follow";
import { readRow, type Tx } from "@/lib/data/changes/rows";
import type { AppliedItem } from "@/lib/data/changes/write-edits";
import type { ParsedEdit } from "@/lib/validation/content";

/**
 * Rule 8 for a place (HSA-299): a place has no name of its own, so its slug follows its latest
 * public name, a `PlaceName` row. A save that adds, changes or removes a place name sets the
 * place's slug again at the end of the call, with its old address kept.
 */
export class NamedPlaces {
  /** For each place: its base slug before the call, and the last edit that named it. */
  private readonly places = new Map<number, { base: string | null | undefined; index: number }>();

  /** Note the places an edit of a place name touches. Call it before the edit is written. */
  async note(tx: Tx, index: number, edit: ParsedEdit, values: Record<string, unknown>): Promise<void> {
    if (edit.type !== "PlaceName") return;
    const ids = new Set<number>();
    if (edit.op !== "create" && edit.id !== undefined) {
      const row = await readRow(tx, "PlaceName", edit.id);
      if (typeof row?.placeId === "number") ids.add(row.placeId);
    }
    if (typeof values.placeId === "number") ids.add(values.placeId);
    for (const placeId of ids) {
      const known = this.places.get(placeId);
      this.places.set(placeId, { base: known ? known.base : await baseSlugOf(tx, "Place", placeId), index });
    }
  }

  /**
   * Set each noted place's slug by its latest name. A slug change is part of the change, so the
   * review shows it: in the place's own item when the call has one, otherwise in a new item.
   */
  async follow(tx: Tx, items: AppliedItem[]): Promise<void> {
    for (const [placeId, { base, index }] of this.places) {
      const own = items.find((item) => item.type === "Place" && item.id === placeId && item.op !== "delete");
      // A slug typed in the same call (item 175) wins over the name: the name does not set it again.
      if (own?.op === "update" && own.before && own.after && own.before.slug !== own.after.slug) continue;
      const before = await readRow(tx, "Place", placeId);
      if (!before || !(await followSlug(tx, "Place", placeId, base))) continue;
      if (own) {
        own.after = await readRow(tx, "Place", placeId);
        continue;
      }
      await tx.place.update({ where: { id: placeId }, data: { rev: { increment: 1 } } });
      const after = await readRow(tx, "Place", placeId);
      items.push({ index, op: "update", type: "Place", id: placeId, expectedRev: before.rev as number, before, after });
    }
  }
}
