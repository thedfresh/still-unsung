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

/**
 * A merge forwards the loser's addresses to the survivor (architecture 2.6): every row that
 * pointed at the loser, and the loser's own path, now points at the survivor, so a visitor makes
 * one hop. Returns the paths that pointed at the loser, so an undo can point them back, and the
 * loser's own path when it had no row, so an undo can remove the row it made. Call it before the
 * loser is deleted, in the same transaction.
 */
export async function forwardToSurvivor(tx: Tx, type: string, loserId: number, loserSlug: unknown, survivorId: number): Promise<{ paths: string[]; made: string | null }> {
  const paths = (await tx.address.findMany({ where: { entityId: loserId }, select: { path: true }, orderBy: { id: "asc" } })).map((row) => row.path);
  const own = typeof loserSlug === "string" && hasFamily(type) ? addressOf(type, loserSlug) : null;
  const known = own ? await tx.address.findUnique({ where: { path: own }, select: { entityId: true } }) : null;
  // The current path has a row only after a rename: a path with no row is made here, and an undo removes it.
  const made = own && !known ? own : null;
  if (own && known && !paths.includes(own)) paths.push(own);
  await tx.address.updateMany({ where: { entityId: loserId }, data: { entityId: survivorId } });
  if (own) await tx.address.upsert({ where: { path: own }, create: { path: own, entityId: survivorId }, update: { entityId: survivorId } });
  return { paths, made };
}
