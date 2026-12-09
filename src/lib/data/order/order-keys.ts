import type { Tx } from "@/lib/data/changes/rows";

/**
 * The database holds save rules 9, 11 and 16 (distinct set positions, segment sort keys and bill
 * positions) as unique keys that are DEFERRABLE INITIALLY DEFERRED (migration `deferrable_order_constraints`).
 * A save may move rows past each other; the keys are checked at the end of it.
 */
export const ORDER_KEYS = ["sets_showId_position_key", "segments_setId_sortKey_key", "bill_entries_showId_position_key"] as const;

/**
 * Check the order keys now, so a duplicate fails inside the save, where its error can still be put in words.
 * IMMEDIATE lasts to the end of the transaction, so the keys go back to DEFERRED after the check:
 * a second save in the same transaction can then move rows past each other again.
 */
export async function checkOrderKeysNow(tx: Tx): Promise<void> {
  const names = ORDER_KEYS.map((name) => `"${name}"`).join(", ");
  await tx.$executeRawUnsafe(`SET CONSTRAINTS ${names} IMMEDIATE`);
  await tx.$executeRawUnsafe(`SET CONSTRAINTS ${names} DEFERRED`);
}
