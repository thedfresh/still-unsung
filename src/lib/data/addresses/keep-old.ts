import type { Tx } from "@/lib/data/changes/rows";
import { addressOf, hasFamily } from "./paths";

/**
 * Keep the old path of a renamed record (architecture 2.6, "Old addresses never chain"). Call it
 * in the same transaction as the slug change. The row points at the record itself, so a record
 * renamed twice still forwards its first path in one hop. A path the record takes back later
 * needs no row: the current slug answers first.
 */
export async function keepOldPath(tx: Tx, type: string, id: number, oldSlug: unknown, newSlug: unknown): Promise<void> {
  if (!hasFamily(type) || typeof oldSlug !== "string" || oldSlug === newSlug) return;
  const path = addressOf(type, oldSlug);
  if (path) await tx.address.upsert({ where: { path }, create: { path, entityId: id }, update: { entityId: id } });
}
