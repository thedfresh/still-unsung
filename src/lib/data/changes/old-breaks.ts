import { Prisma } from "@/generated/prisma/client";
import { modelInfo } from "@/lib/content-access";
import type { Row } from "@/lib/changes/labels";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { checkRules } from "@/lib/data/rules";
import type { Scope, Violation } from "@/lib/data/rules/types";
import { inSavepoint } from "@/lib/data/order/savepoint";

/**
 * Old breaks in an undo (data-model item 130, the user's decision of 2026-12-09). An undo refuses
 * only a break that it makes. A break that a record of the change already had in the state the
 * undo brings back (the `before` the change stored) does not refuse it. A break on a record the
 * change did not touch is always the undo's to answer for.
 */

const SKIPPED = ["id", "rev", "createdAt", "updatedAt"];

const breakKey = (violation: Violation) => `${violation.rule}:${violation.record}`;

/** Write the stored state of each updated record, then run the rules. A restored record is in its stored state already. */
async function breaksInStoredState(tx: Tx, scope: Scope, stored: ReadonlyMap<string, Row>): Promise<Set<string>> {
  const found = await inSavepoint(tx, async () => {
    for (const [key, row] of stored) {
      const split = key.indexOf(":");
      const type = key.slice(0, split);
      const known = modelInfo(type).fields;
      const data: Record<string, unknown> = {};
      for (const [name, value] of Object.entries(row)) {
        if (!(name in known) || SKIPPED.includes(name)) continue;
        data[name] = value === null && known[name]?.type === "Json" ? Prisma.DbNull : value;
      }
      await delegateOf(tx, type).updateMany({ where: { id: Number(key.slice(split + 1)) }, data });
    }
    return (await checkRules(tx, scope)).map(breakKey);
  });
  // A state that cannot be written (a link to a record that is gone) has no old breaks.
  return new Set(found ?? []);
}

/** The violations that the undo itself makes. `stored` is the state before the change, by `Type:id`, for each updated record. */
export async function withoutOldBreaks(
  tx: Tx,
  scope: Scope,
  found: Violation[],
  items: ReadonlyArray<{ type: string; id: number }>,
  stored: ReadonlyMap<string, Row>,
): Promise<Violation[]> {
  const touched = new Set(items.map((item) => `${item.type} ${item.id}`));
  if (!found.some((violation) => touched.has(violation.record))) return found;
  const old = await breaksInStoredState(tx, scope, stored);
  return found.filter((violation) => !(touched.has(violation.record) && old.has(breakKey(violation))));
}
