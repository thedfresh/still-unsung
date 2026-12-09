import { describe, expect, it } from "vitest";
import { listChangesets } from "@/lib/data/changes/list";
import { newSourceEdit } from "@/lib/sources/new-source";
import { madeInSave } from "../support/made-in-save";

// HSA-407: a source made in the cite form's save, before the citation that needs it. It is the
// same path as a new person (`new-person.test.ts`). Invented data only.

const { db, save, undo, makeShow } = madeInSave();

const source = (title: string) => newSourceEdit({ id: -1, label: title });
const cite = (showId: number, extra: Record<string, unknown> = {}) => ({ op: "create", type: "Citation", fields: { entityId: showId, aspect: "SHOW_DATE", sourceId: { ref: "new-source-1" }, ...extra } });

describe("a new source made with the citation that uses it", () => {
  it("makes the source once, keyed from its title, and the citation points at it", async () => {
    const showId = await makeShow();
    // Two citations of one typed title: the draft sends one create and both citations point at it.
    const changesetId = await save([source("Invented Flyer"), cite(showId), cite(showId, { aspect: "SHOW_PLACE" })]);
    const made = await db.source.findMany();
    expect(made.map((s) => [s.title, s.key])).toEqual([["Invented Flyer", "invented-flyer"]]);
    expect(await db.citation.count({ where: { sourceId: made[0].id } })).toBe(2);
    expect((await undo(changesetId)).status).toBe("undone");
    expect(await db.source.count()).toBe(0);
    expect(await db.citation.count()).toBe(0);
  });

  it("shows on the Changes page as a new source, a new person and a citation that names both (HSA-472)", async () => {
    const showId = await makeShow();
    const person = { op: "create", type: "Person", ref: "new-person-1", fields: { name: "Invented Relayer" } };
    const changesetId = await save([source("Invented Hotline"), person, cite(showId, { contributorId: { ref: "new-person-1" } })]);
    const line = (await listChangesets()).changes.find((change) => change.id === changesetId)!;
    const lines = line.readoutData.groups.flatMap((group) => group.cards);
    expect(lines.map((card) => `${card.action} ${card.title}`)).toEqual(expect.arrayContaining([expect.stringContaining("Invented Hotline"), expect.stringContaining("Invented Relayer")]));
    expect(line.readout).toContain('source: (new) Source "Invented Hotline"');
    expect(line.readout).toContain('contributor: (new) Person "Invented Relayer"');
    expect(await db.citation.count({ where: { contributor: { name: "Invented Relayer" }, source: { title: "Invented Hotline" } } })).toBe(1);
  });

  it("gives a taken key the first free number", async () => {
    await save([source("Invented Flyer")]);
    await save([source("Invented Flyer")]);
    expect((await db.source.findMany({ orderBy: { id: "asc" }, select: { key: true } })).map((s) => s.key)).toEqual(["invented-flyer", "invented-flyer-2"]);
  });

  it("rolls the source back with the citation when the save fails", async () => {
    const showId = await makeShow();
    // The citation names a record that does not exist as its contributor, so the save fails after the source create.
    await expect(save([source("Invented Flyer"), cite(showId, { contributorId: 999999 })])).rejects.toThrow();
    expect(await db.source.count()).toBe(0);
    expect(await db.citation.count()).toBe(0);
    expect(await db.changeset.count()).toBe(0);
  });

  it("refuses a blank title", async () => {
    await expect(save([source("   ")])).rejects.toThrow(/not valid/);
    expect(await db.source.count()).toBe(0);
  });
});
