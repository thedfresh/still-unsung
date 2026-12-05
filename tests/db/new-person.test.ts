import { describe, expect, it } from "vitest";
import { madeInSave } from "../support/made-in-save";

// Item 152 (HSA-326): a person made inside another editor's save gets a key from the name, in the
// same save as the record that uses them, and one undo removes both. Invented data only.

const { db, save, undo, makeShow } = madeInSave();

const person = (ref: string, name: string) => ({ op: "create", type: "Person", ref, fields: { name } });

describe("a new person made in the lineup, the credits and the bill", () => {
  it("makes the person and the lineup entry in one change, and one undo removes both", async () => {
    const showId = await makeShow();
    const changesetId = await save([person("p1", "Gus Smith"), { op: "create", type: "LineupEntry", fields: { showId, personId: { ref: "p1" }, absent: false, sings: false, certainty: "CONFIRMED" } }]);
    const made = await db.person.findFirstOrThrow({ where: { name: "Gus Smith" } });
    expect(made.key).toBe("gus-smith");
    expect(made.slug).toBe("gus-smith");
    expect(await db.lineupEntry.count({ where: { showId, personId: made.id } })).toBe(1);
    const result = await undo(changesetId);
    expect(result.status).toBe("undone");
    expect(await db.person.count()).toBe(0);
    expect(await db.lineupEntry.count()).toBe(0);
  });

  it("makes the person and the bill entry in one change, and one undo removes both", async () => {
    const showId = await makeShow();
    const changesetId = await save([person("p1", "Gus Smith"), { op: "create", type: "BillEntry", fields: { showId, position: 1, role: "OPENER", certainty: "CONFIRMED", actPersonId: { ref: "p1" } } }]);
    const made = await db.person.findFirstOrThrow({ where: { name: "Gus Smith" } });
    expect(await db.billEntry.count({ where: { actPersonId: made.id } })).toBe(1);
    expect((await undo(changesetId)).status).toBe("undone");
    expect(await db.person.count()).toBe(0);
    expect(await db.billEntry.count()).toBe(0);
  });

  it("makes the person and the credit in one change, and one undo removes both", async () => {
    const kind = await db.workKind.create({ data: { name: "Song" } });
    const role = await db.creditRole.create({ data: { name: "Words" } });
    const changesetId = await save([
      { op: "create", type: "Work", ref: "w1", fields: { title: "Invented Song", workKindId: kind.id } },
      person("p1", "Gus Smith"),
      { op: "create", type: "Credit", fields: { workId: { ref: "w1" }, personId: { ref: "p1" }, roleId: role.id, kind: "AS_CREDITED", certainty: "CONFIRMED", position: 0 } },
    ]);
    const made = await db.person.findFirstOrThrow({ where: { name: "Gus Smith" } });
    expect(await db.credit.count({ where: { personId: made.id } })).toBe(1);
    expect((await undo(changesetId)).status).toBe("undone");
    expect(await db.person.count()).toBe(0);
    expect(await db.credit.count()).toBe(0);
  });

  it("gives a taken key the first free number, also for two people with one name in one save", async () => {
    await save([person("p1", "Gus Smith")]);
    await save([person("p2", "Gus Smith"), person("p3", "Gus Smith")]);
    const keys = (await db.person.findMany({ select: { key: true }, orderBy: { id: "asc" } })).map((row) => row.key);
    expect(keys).toEqual(["gus-smith", "gus-smith-2", "gus-smith-3"]);
  });

  it("keeps a key that the edit gives (an undo brings a person back with the old key)", async () => {
    await save([{ op: "create", type: "Person", fields: { name: "Gus Smith", key: "gus-the-guitarist" } }]);
    expect((await db.person.findFirstOrThrow()).key).toBe("gus-the-guitarist");
  });
});
