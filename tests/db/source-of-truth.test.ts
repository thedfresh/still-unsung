import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { markerDate, setMarker } from "@/lib/data/source-of-truth/marker";
import { fixtureImport } from "../support/fixture-import";
import { resetDatabase } from "../support/reset-database";

// HSA-429: the import refuses a marked database. The unmarked run is the whole of
// tests/db/import-legacy.test.ts, which has no marker.
const run = fixtureImport();
const prisma = run.prisma;

beforeEach(() => resetDatabase(prisma));
// Leave no marker behind: the other import tests share this database.
afterEach(() => resetDatabase(prisma));
afterAll(() => run.end());

describe("the source-of-truth marker", () => {
  it("is not set on a new database, sets once and refuses a second time", async () => {
    expect(await markerDate(prisma)).toBeNull();
    expect(await setMarker(prisma)).toBe(true);
    const first = await markerDate(prisma);
    expect(first).toBeInstanceOf(Date);
    expect(await setMarker(prisma)).toBe(false);
    expect(await markerDate(prisma)).toEqual(first);
  });

  it("holds one row at most", async () => {
    await setMarker(prisma);
    await expect(prisma.sourceOfTruthMarker.create({ data: { id: 2 } })).rejects.toThrow();
  });

  it("stops the import before any write, whatever the database is called", async () => {
    await prisma.user.create({ data: { email: "keep@example.test", name: "Keep", role: "ADMIN" } });
    await setMarker(prisma);
    await expect(run.run({})).rejects.toThrow(/marked as the source of truth/);
    expect(await prisma.user.count()).toBe(1);
    expect(await markerDate(prisma)).not.toBeNull();
  }, 60_000);
});
