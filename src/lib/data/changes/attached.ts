import { evidenceRefusalWords } from "@/lib/data/wording/evidence";
import { referrersOf } from "@/lib/data/compound/referrers";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { ROW_USES } from "@/lib/data/lyrics/uses";
import { rowsTickingVariant, rowsUsingPassage } from "@/lib/data/rules/lyrics-rules";

/** What still points at a record that a delete would remove. */
export interface Attached {
  /** The count of each type that points at it. */
  counts: Map<string, number>;
  /** The first few of them, "PortionEntry 12". */
  examples: string[];
  /** The changes that name the record as their evidence. */
  evidence: number;
  /** Rule 32 (HSA-367): the rows that use a passage, each as "1981-03-14 · Test Band · Test Song". */
  rows: string[];
  /** Rule 35 (HSA-371): the rows that tick a variant, each as "1981-03-14 · Test Band · set 1, row 2". */
  ticks: string[];
}

/**
 * What still points at a record: a count and the first few IDs for each type. Empty when nothing
 * does. `evidence` counts the changes that name the record as their evidence. The agent cannot
 * move those, so they are kept apart from the attachments. The rows that use a passage, and the
 * rows that tick a variant, are named one by one, by show date and band, and are not counted again.
 */
export async function findAttached(tx: Tx, type: string, id: number): Promise<Attached> {
  const counts = new Map<string, number>();
  const examples: string[] = [];
  let evidence = 0;
  const rows = type === "Passage" ? await rowsUsingPassage(tx, id) : [];
  const ticks = type === "Variant" ? await rowsTickingVariant(tx, id) : [];
  for (const [model, fields] of referrersOf(type)) {
    if (type === "Passage" && ROW_USES.includes(model)) continue;
    if (type === "Variant" && model === "SegmentVariant") continue;
    const where = { OR: fields.map((field) => ({ [field]: id })) };
    const delegate = delegateOf(tx, model);
    const count = await delegate.count({ where });
    if (count === 0) continue;
    if (model === "Changeset") {
      evidence += count;
      continue;
    }
    counts.set(model, count);
    const found = await delegate.findMany({ where, select: { id: true }, take: 3 });
    examples.push(...found.map((row) => `${model} ${String(row.id)}`));
  }
  return { counts, examples, evidence, rows, ticks };
}

/** The message for a record that is the evidence of earlier changes. */
export function evidenceRefusal(index: number, name: string, count: number): string {
  return `Edit ${index}: ${name} ${evidenceRefusalWords(count)}.`;
}
