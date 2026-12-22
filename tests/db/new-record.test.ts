import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { recentChanges } from "@/lib/data/changes/recent";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { readListPane } from "@/lib/data/list-pane";
import { createListRecord } from "@/lib/data/records/new-record";
import { entityGrid } from "@/lib/entity-grid";
import type { EntityKind } from "@/lib/entity-lists";
import { gridStateOf, shownGridRows } from "@/lib/lists/grid";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import { getPrisma } from "@/lib/db";
import { NEW_RECORD_KINDS, newListRecordEdits, type NewRecordKindName } from "@/lib/records/new-record";
import type { CurrentUser } from "@/lib/roles";
import { seedActors } from "../support/actors";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { entity, songWorkKind } from "../support/show-builder";

// HSA-401: a song, a person, a band, a place or a source made from its admin list page, through
// the shared save (every save rule, one changeset, Undo). Invented data only.

const db = getPrisma();
const evidence = { ownKnowledge: true };
let admin: CurrentUser;
let agent: CurrentUser;

beforeEach(async () => {
  await resetDatabase(db);
  ({ admin, agent } = await seedActors());
});
afterAll(async () => {
  await db.$disconnect();
});

/** Make a record through the list page's save as the admin; fails the test when it is not saved. */
async function make(kind: NewRecordKindName, name: string) {
  const result = await createListRecord({ kind, name, evidence }, async () => admin);
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  return result;
}

/** The stored record of a kind with its own record row, without what differs between any two new records. */
async function stored(kind: NewRecordKindName, id: number): Promise<Record<string, unknown>> {
  const entityRow = { entity: { select: { isPublic: true, pageText: true } } };
  const rows: Record<NewRecordKindName, () => Promise<object>> = {
    work: () => db.work.findUniqueOrThrow({ where: { id }, include: entityRow }),
    person: () => db.person.findUniqueOrThrow({ where: { id }, include: entityRow }),
    band: () => db.band.findUniqueOrThrow({ where: { id }, include: entityRow }),
    place: () => db.place.findUniqueOrThrow({ where: { id }, include: { ...entityRow, names: { select: { name: true, position: true } } } }),
    source: () => db.source.findUniqueOrThrow({ where: { id }, include: entityRow }),
  };
  const row = (await rows[kind]()) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(row).filter(([name]) => !["id", "createdAt", "updatedAt"].includes(name)));
}

/** The catalogue list of each kind. */
const LIST_OF: Record<NewRecordKindName, EntityKind> = { work: "works", person: "people", band: "bands", place: "places", source: "sources" };

/** The table of each kind's record. */
const COUNT: Record<NewRecordKindName, () => Promise<number>> = {
  work: () => db.work.count(),
  person: () => db.person.count(),
  band: () => db.band.count(),
  place: () => db.place.count(),
  source: () => db.source.count(),
};

/** The slug of a record named "Invented <kind>". A new source has no kind yet, so it is not an album and gets none (item 208). */
const slugOf = (kind: string) => (kind === "source" ? null : `invented-${kind}`);

describe("a new record from its admin list page", () => {
  it("makes each kind with its slug and the default public mark, as one change line; Undo removes it", async () => {
    await songWorkKind();
    for (const kind of NEW_RECORD_KINDS) {
      const before = await COUNT[kind]();
      const { recordId, changesetId } = await make(kind, `  Invented   ${kind} `);
      const record = await stored(kind, recordId);
      expect(record.entity).toEqual({ isPublic: NEW_RECORD_PANEL_FIELDS.publicMark, pageText: null });
      expect(record.slug).toBe(slugOf(kind));
      const lines = await recentChanges(1);
      expect(lines.map((line) => line.id)).toEqual([changesetId]);
      // The kind's list finds the new record by its name (HSA-472).
      const found = await readListPane({ kind: LIST_OF[kind], deleted: null });
      const spec = entityGrid(LIST_OF[kind], "all");
      const shown = shownGridRows(found.rows, gridStateOf(new URLSearchParams({ q: `invented ${kind}` }), spec), spec);
      expect(shown.map((row) => row.id)).toContain(recordId);
      expect((await undoAsAdmin(admin, changesetId)).status).toBe("undone");
      expect(await COUNT[kind]()).toBe(before);
    }
  });

  it("gives a song its title and the usual work kind, a song", async () => {
    const song = await songWorkKind();
    await db.workKind.create({ data: { name: "poem" } });
    const { recordId } = await make("work", "Invented Song");
    expect(await stored("work", recordId)).toMatchObject({ title: "Invented Song", workKindId: song, titleStatus: "KNOWN" });
  });

  it("gives a place its typed name as its first name", async () => {
    const { recordId } = await make("place", "Invented Hall");
    expect((await stored("place", recordId)).names).toEqual([{ name: "Invented Hall", position: 1 }]);
  });

  it("makes a person's and a source's key from the name, with the first free number when it is taken", async () => {
    await db.person.create({ data: { id: await entity("PERSON"), key: "gus-inventor", name: "Someone Else" } });
    expect((await stored("person", (await make("person", "Gus Inventor")).recordId)).key).toBe("gus-inventor-2");
    const first = await stored("source", (await make("source", "Invented Album")).recordId);
    const second = await stored("source", (await make("source", "Invented Album")).recordId);
    expect([first.key, second.key, first.zoteroKey]).toEqual(["invented-album", "invented-album-2", null]);
  });

  it("refuses a blank name and saves nothing", async () => {
    const result = await createListRecord({ kind: "band", name: "   ", evidence }, async () => admin);
    expect(result).toEqual({ status: "blocked", messages: ["Give the name."] });
    expect(await db.changeset.count()).toBe(0);
  });

  it("makes the same record as an agent's create with the same edits, for each kind", async () => {
    const workKindId = await songWorkKind();
    for (const kind of NEW_RECORD_KINDS) {
      const { recordId, changesetId } = await make(kind, `Invented ${kind}`);
      const { slug: formSlug, ...fromForm } = await stored(kind, recordId);
      expect(formSlug).toBe(slugOf(kind));
      // The key is free again for the agent's record. The slug is not: an undone record's address stays kept.
      expect((await undoAsAdmin(admin, changesetId)).status).toBe("undone");
      const preview = await previewChanges(agent.id, { evidence, edits: newListRecordEdits(kind, `Invented ${kind}`, workKindId) });
      const applied = await applyChanges(agent.id, preview.token as string);
      if (!applied.ok) throw new Error(`agent's create not applied: ${JSON.stringify(applied)}`);
      const made = await db.changesetItem.findFirstOrThrow({ where: { changesetId: applied.changesetId, action: "CREATE" }, orderBy: { id: "asc" }, select: { recordId: true } });
      const { slug, ...fromAgent } = await stored(kind, made.recordId);
      expect(fromAgent).toEqual(fromForm);
      expect(slug).toBe(formSlug === null ? null : `${formSlug}-2`);
    }
  });

  it("lets an agent create a source with a title only: the save makes its key", async () => {
    const preview = await previewChanges(agent.id, { evidence, edits: [{ op: "create", type: "Source", fields: { title: "Invented Live Album" } }] });
    const applied = await applyChanges(agent.id, preview.token as string);
    expect(applied.ok).toBe(true);
    expect((await db.source.findFirstOrThrow({ select: { key: true } })).key).toBe("invented-live-album");
  });
});
