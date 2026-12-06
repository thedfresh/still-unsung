import type { Tx } from "@/lib/data/changes/rows";
import { KEY_MADE_FROM, keyFor } from "./slugs";

/**
 * Item 152, the save's side: a new person or a new source sent with no key gets one from its name
 * or title (`keyFor`, the rule beside the slug rule; a source since HSA-401, so the admin's "New
 * source" and an agent's `create Source` send the same edit). The first free key is read inside
 * the save's own transaction, so two new people with one name in one save get `gus-smith` and
 * `gus-smith-2`. A key that is sent (an undo brings a record back with the old one) is kept.
 */

/** Whether a key is taken, by type. One entry for each type of `KEY_MADE_FROM`. */
const TAKEN: Record<string, (tx: Tx, key: string) => Promise<boolean>> = {
  Person: async (tx, key) => (await tx.person.findUnique({ where: { key }, select: { id: true } })) !== null,
  Source: async (tx, key) => (await tx.source.findUnique({ where: { key }, select: { id: true } })) !== null,
};

/** The values of a create, with the key the save makes when none was sent. */
export async function fillRecordKey(tx: Tx, type: string, values: Record<string, unknown>): Promise<Record<string, unknown>> {
  const from = Object.hasOwn(KEY_MADE_FROM, type) ? values[KEY_MADE_FROM[type]] : undefined;
  if (typeof values.key === "string" || typeof from !== "string") return values;
  const key = await keyFor(from, (candidate) => TAKEN[type](tx, candidate));
  return { ...values, key };
}
