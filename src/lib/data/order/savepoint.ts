import type { Tx } from "@/lib/data/changes/rows";

/**
 * Run `work` inside a savepoint and roll its writes back. Returns what `work` returned, or null
 * when it failed: the failure is rolled back too, so the transaction stays usable.
 */
export async function inSavepoint<T>(tx: Tx, work: () => Promise<T>): Promise<T | null> {
  await tx.$executeRawUnsafe("SAVEPOINT trial");
  let result: T | null = null;
  try {
    result = await work();
  } catch {
    result = null;
  }
  await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT trial");
  await tx.$executeRawUnsafe("RELEASE SAVEPOINT trial");
  return result;
}
