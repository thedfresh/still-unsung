/**
 * The time limit of one save transaction: a preview's trial run, an apply, an undo and the admin's
 * pending preview. These run many small queries, and a large change (a delete with its parts, a
 * complex add) can hold hundreds of edits (HSA-457), so the limit is generous. The Prisma default
 * is 5 seconds. A change of 400 edits took about 1.5 seconds in the database test.
 */
export const SAVE_TRANSACTION_TIMEOUT_MS = 120_000;
