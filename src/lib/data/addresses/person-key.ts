import type { Tx } from "@/lib/data/changes/rows";
import { keyFor } from "./slugs";

/**
 * Item 152, the save's side: a new person sent with no key gets one from the name (`keyFor`, the
 * rule beside the slug rule). The first free key is read inside the save's own transaction, so
 * two new people with one name in one save get `gus-smith` and `gus-smith-2`. A key that is sent
 * (an undo brings a person back with the old one) is kept.
 */
export async function fillPersonKey(tx: Tx, type: string, values: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (type !== "Person" || typeof values.key === "string" || typeof values.name !== "string") return values;
  const key = await keyFor(values.name, async (candidate) => (await tx.person.findUnique({ where: { key: candidate }, select: { id: true } })) !== null);
  return { ...values, key };
}
