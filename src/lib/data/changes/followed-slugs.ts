import { baseSlugOf, followSlug } from "@/lib/data/addresses/follow";
import { delegateOf, readRow, type Tx } from "@/lib/data/changes/rows";
import type { AppliedItem } from "@/lib/data/changes/write-edits";
import type { ParsedEdit } from "@/lib/validation/content";

/**
 * Rule 8 for a record whose slug follows other rows (HSA-299):
 * - a place has no name of its own, so its slug follows its latest public name, a `PlaceName` row;
 * - a work whose title another work shares follows its writers, its `Credit` rows (item 188).
 * A save that adds, changes or removes such a row sets the record's slug again at the end of the
 * call, with its old address kept.
 */
export class FollowedSlugs {
  /** For each record: its base slug before the call, and the last edit that touched its rows. */
  private readonly records = new Map<number, { base: string | null | undefined; index: number }>();

  constructor(
    private readonly owner: "Place" | "Work",
    private readonly row: "PlaceName" | "Credit",
    private readonly field: "placeId" | "workId",
  ) {}

  /** Note the records an edit of a row touches. Call it before the edit is written. */
  async note(tx: Tx, index: number, edit: ParsedEdit, values: Record<string, unknown>): Promise<void> {
    if (edit.type !== this.row) return;
    const ids = new Set<number>();
    if (edit.op !== "create" && edit.id !== undefined) {
      const row = await readRow(tx, this.row, edit.id);
      if (typeof row?.[this.field] === "number") ids.add(row[this.field] as number);
    }
    if (typeof values[this.field] === "number") ids.add(values[this.field] as number);
    for (const id of ids) {
      const known = this.records.get(id);
      this.records.set(id, { base: known ? known.base : await baseSlugOf(tx, this.owner, id), index });
    }
  }

  /**
   * Set each noted record's slug again. A slug change is part of the change, so the review shows
   * it: in the record's own item when the call has one, otherwise in a new item.
   */
  async follow(tx: Tx, items: AppliedItem[]): Promise<void> {
    for (const [id, { base, index }] of this.records) {
      const own = items.find((item) => item.type === this.owner && item.id === id && item.op !== "delete");
      // A slug typed in the same call (item 175) wins: the rows do not set it again.
      if (own?.op === "update" && own.before && own.after && own.before.slug !== own.after.slug) continue;
      const before = await readRow(tx, this.owner, id);
      // A record made in this call: its first slug was never public, so it keeps no old address.
      const made = own?.op === "create";
      // Only a change of what the slug follows sets it again (a work with no slug keeps none).
      if (!made && (await baseSlugOf(tx, this.owner, id)) === base) continue;
      if (!before || !(await followSlug(tx, this.owner, id, made ? undefined : base, { keepOld: !made }))) continue;
      if (own) {
        own.after = await readRow(tx, this.owner, id);
        continue;
      }
      await delegateOf(tx, this.owner).updateMany({ where: { id }, data: { rev: { increment: 1 } } });
      const after = await readRow(tx, this.owner, id);
      items.push({ index, op: "update", type: this.owner, id, expectedRev: before.rev as number, before, after });
    }
  }
}
