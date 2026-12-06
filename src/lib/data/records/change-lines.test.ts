import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { recentChangeItems } from "./change-lines";

// Invented data: record 1 has seven changes, record 2 has two, record 3 has none.
const CHANGES: Record<number, number[]> = { 1: [11, 10, 9, 8, 7, 6, 5], 2: [20, 12], 3: [] };

function fakeDb() {
  const groupBy = vi.fn(async ({ where }: { where: { OR: Array<{ recordId: number; changesetId?: { lt: number } }> } }) =>
    where.OR.flatMap(({ recordId, changesetId }) => {
      const found = CHANGES[recordId].filter((id) => changesetId === undefined || id < changesetId.lt);
      return found.length > 0 ? [{ recordId, _max: { changesetId: Math.max(...found) } }] : [];
    }),
  );
  const findMany = vi.fn(async ({ where }: { where: { OR: Array<{ recordId: number; changesetId: number }> } }) =>
    where.OR.map((p) => ({ ...p, action: "UPDATE", changeset: { summary: "", appliedAt: null } })),
  );
  return { db: { changesetItem: { groupBy, findMany } } as unknown as PrismaClient, groupBy, findMany };
}

describe("recentChangeItems", () => {
  it("reads the newest 5 changes of each record in a fixed number of queries", async () => {
    const { db, groupBy, findMany } = fakeDb();
    const items = await recentChangeItems(db, [1, 2, 3], ["shows"], 5);
    expect(items.filter((i) => i.recordId === 1).map((i) => i.changesetId)).toEqual([11, 10, 9, 8, 7]);
    expect(items.filter((i) => i.recordId === 2).map((i) => i.changesetId)).toEqual([20, 12]);
    expect(groupBy.mock.calls.length).toBeLessThanOrEqual(5);
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it("makes no read of items for records with no change", async () => {
    const { db, findMany } = fakeDb();
    expect(await recentChangeItems(db, [3], ["shows"], 5)).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
