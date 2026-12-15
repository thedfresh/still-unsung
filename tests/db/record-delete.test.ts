import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { type RecordLosses } from "@/lib/data/compound/record-losses";
import { deletedRecordLine, deleteRecord, recordDeletePlan } from "@/lib/data/records/delete-record";
import { agentDelete, asAdmin, ctx, db, helpers, itemsBy, own, richBand, richPerson, richPlace, richSource, richWork, setupRecordDelete, snapshot, type Helpers } from "../support/record-delete-fixtures";

// HSA-402: a work, person, band, place or source is deleted from its editor with everything that
// hangs from it, in one change with one Undo, through the same delete with parts as the agent's
// `delete_with_parts`. Each test record has a citation, a note and an outside ID. What blocks the
// delete is in `record-delete-blocks.test.ts`. Invented data only.

beforeEach(setupRecordDelete);
afterAll(async () => {
  await db.$disconnect();
});

interface Kind {
  type: string;
  name: string;
  build: (h: Helpers) => Promise<number>;
  goes: string[];
  /** What else changes when the record goes: the other end of each link, and the notes that link to it. */
  losses: (h: Helpers) => RecordLosses;
  /** The tables the delete empties of every row the builder made. */
  emptied: Array<keyof Awaited<ReturnType<typeof snapshot>>>;
}

/** The note on the helper work that links to the record: a wikilink that stops working. */
const noteLink = (h: Helpers) => ({ notes: 1, pages: 0, places: [{ name: 'note on work "Invented Helper Song"', href: `/admin/works/${h.work}` }] });
const helperWork = (h: Helpers) => ({ name: 'work "Invented Helper Song"', href: `/admin/works/${h.work}` });

const KINDS: Kind[] = [
  {
    type: "Work",
    name: 'work "Invented Song"',
    build: richWork,
    goes: ["2 versions", "1 passage", "1 place in the words", "1 variant", "1 line of a variant", "1 link between versions", "1 usual singer", "2 credits", "1 suite link", "1 link between a source and a work", "8 citations", "1 mention", "8 outside IDs", "8 notes"],
    losses: (h) => ({
      links: [
        { other: helperWork(h), tail: 'loses its part work "Invented Song"' },
        { other: { name: 'source "Invented Book"', href: `/admin/sources/${h.book}` }, tail: 'loses its link to work "Invented Song"' },
      ],
      wikilinks: noteLink(h),
    }),
    emptied: ["passages", "versions", "versionPassages", "versionBases", "variants", "variantPassages", "workSingers", "credits", "suiteParts", "sourceWorks", "references", "externalIds"],
  },
  { type: "Person", name: 'person "Invented Player"', build: (h) => richPerson(h), goes: ["1 instrument", "1 citation", "1 mention", "1 outside ID", "1 note"], losses: (h) => ({ links: [], wikilinks: noteLink(h) }), emptied: ["personInstruments", "references", "externalIds"] },
  { type: "Band", name: 'band "Invented Band"', build: richBand, goes: ["1 period", "1 member entry", "1 instrument", "3 citations", "3 outside IDs", "3 notes"], losses: (h) => ({ links: [], wikilinks: noteLink(h) }), emptied: ["bands", "lineup", "lineupInstruments", "periods", "externalIds"] },
  // A place reads by its main name (item 194): with no mark, its latest name.
  { type: "Place", name: 'place "Invented Arena"', build: richPlace, goes: ["2 names", "2 citations", "2 outside IDs", "2 notes"], losses: (h) => ({ links: [], wikilinks: noteLink(h) }), emptied: ["places", "placeNames", "externalIds"] },
  {
    type: "Source",
    name: 'source "Invented Tape List"',
    build: richSource,
    goes: ["1 link between a source and a work", "1 creator", "2 citations", "2 outside IDs", "2 notes"],
    losses: (h) => ({ links: [{ other: helperWork(h), tail: 'loses its link to source "Invented Tape List"' }], wikilinks: null }),
    emptied: ["sourceWorks", "sourceCreators", "externalIds"],
  },
];

describe("a record's delete from its editor (HSA-402)", () => {
  for (const kind of KINDS) {
    it(`${kind.type}: lists what goes, deletes every dependent record in one change, one Undo brings it all back, and the agent's delete with parts makes the same edits`, async () => {
      const h = await helpers();
      const id = await kind.build(h);
      const before = await snapshot();

      const plan = await recordDeletePlan(kind.type, id);
      expect(plan).toEqual({ type: kind.type, id, rev: expect.any(Number), name: kind.name, goes: kind.goes, blocks: [], refusal: null, losses: kind.losses(h) });

      const changesBefore = await db.changeset.count();
      const result = await deleteRecord({ type: kind.type, id, rev: plan!.rev, evidence: own }, asAdmin);
      if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
      expect(await db.changeset.count()).toBe(changesBefore + 1);

      const after = await snapshot();
      for (const table of kind.emptied) expect(after[table], table).toEqual([]);
      // The record and its own notes, citations and outside IDs are gone; the helpers' records stay.
      expect(after.entities.some((e) => e.id === id)).toBe(false);
      expect(after.citations).toEqual([]);
      // The note on the helper work that links to the record stays: it is on a record that stays.
      expect((await db.note.findMany()).filter((n) => !n.body.startsWith("See [["))).toEqual([]);
      expect(after.attachments.every((a) => a.entityId === h.work)).toBe(true);
      // The address is set to none, and the backlink goes with the record; the Undo restores both (the snapshot below).
      expect(after.addresses.every((a) => a.entityId !== id)).toBe(true);
      expect(after.backlinks.every((b) => b.toEntityId !== id)).toBe(true);
      expect([await db.person.count({ where: { id: h.person } }), await db.work.count({ where: { id: h.work } }), await db.source.count({ where: { id: h.book } })]).toEqual([1, 1, 1]);

      // The list's line names the record and says what went, in the review's words.
      expect(await deletedRecordLine(kind.type, result.changesetId)).toEqual({ changesetId: result.changesetId, name: kind.name, goes: kind.goes, undone: false });

      const undone = await undoAsAdmin(ctx.admin, result.changesetId);
      if (undone.status !== "undone") throw new Error(`undo refused: ${JSON.stringify(undone)}`);
      expect(await snapshot()).toEqual(before);
      expect((await deletedRecordLine(kind.type, result.changesetId))?.undone).toBe(true);

      // The agent's delete with parts makes the same changes: the same deletes and the same updates.
      const adminTook = await itemsBy(result.changesetId);
      const agentChange = await agentDelete(kind.type, id);
      expect(await itemsBy(agentChange)).toEqual(adminTook);
      // The items hold the display version the work cleared before it went: the comparison covers it.
      if (kind.type === "Work") expect(adminTook.some((item) => item.startsWith('["DELETE","works",') && item.includes("displayVersionId"))).toBe(true);
    });
  }
});
