import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { searchPicker } from "@/lib/data/picker";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";

// The admin record picker (HSA-270): the database sorts and limits by name, so a search with
// more matches than the limit still gives the first results by name.

const db = getPrisma();

beforeEach(async () => {
  await resetDatabase(db);
});
afterAll(async () => {
  await db.$disconnect();
});

describe("searchPicker with more matches than the limit", () => {
  it("returns the first 15 bands by name, not the first 15 by ID", async () => {
    // 40 bands, made from the last name to the first: the IDs run against the name order.
    for (let n = 39; n >= 0; n--) {
      const entity = await db.entity.create({ data: { kind: "BAND" } });
      await db.band.create({ data: { id: entity.id, name: `${n % 2 === 0 ? "The " : ""}Band ${String(n).padStart(2, "0")}` } });
    }
    const found = await searchPicker("band", "band");
    expect(found).toHaveLength(15);
    expect(found.map((choice) => choice.label)).toEqual(
      Array.from({ length: 15 }, (_, n) => `${n % 2 === 0 ? "The " : ""}Band ${String(n).padStart(2, "0")}`),
    );
  });

  it("returns the first 15 bands by name when there are more than 200 matches", async () => {
    // 230 bands. The first names by name get the highest IDs, so a read of the first 200 by ID
    // would miss them.
    for (let n = 229; n >= 0; n--) {
      const entity = await db.entity.create({ data: { kind: "BAND" } });
      await db.band.create({ data: { id: entity.id, name: `Crowd ${String(n).padStart(3, "0")}` } });
    }
    const found = await searchPicker("band", "crowd");
    expect(found.map((choice) => choice.label)).toEqual(Array.from({ length: 15 }, (_, n) => `Crowd ${String(n).padStart(3, "0")}`));
  });

  it("returns the first 15 people by name for a one-letter search", async () => {
    for (let n = 29; n >= 0; n--) {
      const entity = await db.entity.create({ data: { kind: "PERSON" } });
      await db.person.create({ data: { id: entity.id, name: `Anna ${String(n).padStart(2, "0")}`, key: `anna-${n}` } });
    }
    const found = await searchPicker("person", "a");
    expect(found.map((choice) => choice.label)).toEqual(Array.from({ length: 15 }, (_, n) => `Anna ${String(n).padStart(2, "0")}`));
  });
});
