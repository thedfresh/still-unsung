import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getPrisma } from "@/lib/db";
import { getShowEditData } from "@/lib/data/shows/edit";
import { addMention, addNote, patchMention, patchNote, removeMention, removeNote } from "@/lib/records/record-panel";
import { draftOfData, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { patchBill, removeBill } from "@/lib/shows/draft-ops";
import { withPanel } from "@/lib/shows/draft-panels";
import { removeVocal } from "@/lib/shows/draft-vocals";
import type { ShowDraft } from "@/lib/shows/edit-edits";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";
import { addSegment, addSet, addShow, entity, songWorkKind } from "../support/show-builder";

// HSA-344: what the show editor did in the browser alone, the shared save now does for every
// path. Each test writes as an agent, through the MCP side's preview and apply. Invented data only.

const db = getPrisma();
const evidence = { ownKnowledge: true };
let agentId: string;

type Edit = Record<string, unknown>;

/** Preview and apply the edits as the agent. */
async function apply(edits: Edit[]): Promise<void> {
  const preview = await previewChanges(agentId, { evidence, edits });
  const result = await applyChanges(agentId, preview.token as string);
  expect(result.ok).toBe(true);
}

/** The save refuses the edits, in words that contain `words`. */
async function refuses(edits: Edit[], words: string): Promise<void> {
  await expect(previewChanges(agentId, { evidence, edits })).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining(words) });
}

const setTypeId = async () => (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ agentId } = await seedAgentSource(db));
});
afterAll(async () => {
  await db.$disconnect();
});

describe("the save does what the show editor did alone (HSA-344)", () => {
  it("a band an agent makes without the field is not one of Hunter's bands", async () => {
    await apply([{ op: "create", type: "Band", fields: { name: "Invented Sitters-In" } }]);
    expect((await db.band.findFirstOrThrow()).isHunterBand).toBe(false);
  });

  it("rule 26: refuses a day that does not exist, year 0 and an order on the date below 1", async () => {
    const showTypeId = (await db.showType.findFirstOrThrow()).id;
    const show = (fields: Edit) => [{ op: "create", type: "Show", fields: { showTypeId, ...fields } }];
    await refuses(show({ dateYear: 1978, dateMonth: 2, dateDay: 30 }), "has a date that does not exist. That day does not exist in that month.");
    await refuses(show({ dateYear: 0 }), "the year as a whole number from 1 to 9999");
    await refuses(show({ dateYear: 1978, orderOnDate: 0 }), "has an order on the date that is not allowed");
    await refuses(show({ dateYear: 1978, orderOnDate: -2 }), "has an order on the date that is not allowed");
    // Every record type with a date: a work with an end date that does not exist.
    const workKindId = await songWorkKind();
    await refuses([{ op: "create", type: "Work", fields: { title: "Invented Song", workKindId, dateYear: 1978, dateEndYear: 1978, dateEndMonth: 4, dateEndDay: 31 } }], "Work");
    // A real date, a leap day and an order of 1 go through.
    await apply(show({ dateYear: 1980, dateMonth: 2, dateDay: 29, orderOnDate: 1 }));
  });

  it("rule 26: a stored bad date blocks only a save that writes that record", async () => {
    // A membership with only a leave date is allowed; one whose leave date does not exist is not.
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Invented Band" } })).id;
    const personId = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-member", name: "Invented Member" } })).id;
    const leaveOnly = await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), bandId, personId, dateEndYear: 1980 } });
    await apply([{ op: "update", type: "LineupEntry", id: leaveOnly.id, rev: leaveOnly.rev, fields: { sings: true } }]);
    const other = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-other", name: "Invented Other" } })).id;
    const bad = await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), bandId, personId: other, dateEndYear: 1980, dateEndMonth: 2, dateEndDay: 30 } });
    await apply([{ op: "update", type: "Band", id: bandId, rev: 1, fields: { name: "Invented Band Renamed" } }]);
    await refuses([{ op: "update", type: "LineupEntry", id: bad.id, rev: bad.rev, fields: { sings: true } }], `LineupEntry ${bad.id} has a range end that does not exist`);
    await apply([{ op: "update", type: "LineupEntry", id: bad.id, rev: bad.rev, fields: { dateEndDay: 29 } }]);
  });

  it("clears the extent and portion note of a talk segment, on a create and on an update", async () => {
    const showId = await addShow({ slug: "1984-05-06", year: 1984, month: 5, day: 6 });
    const setId = await addSet(showId, await setTypeId());
    await apply([{ op: "create", type: "Segment", fields: { setId, sortKey: "m", delivery: "SPOKEN", extent: "PARTIAL", portionNote: "the first verse" } }]);
    expect(await db.segment.findFirstOrThrow({ where: { setId, sortKey: "m" }, select: { extent: true, portionNote: true } })).toEqual({ extent: "COMPLETE", portionNote: null });
    // A stored song with a part noted turns into talk: the update clears what the row still holds.
    const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
    const song = await addSegment(setId, "p", { workId, extent: "PARTIAL" });
    await db.segment.update({ where: { id: song }, data: { portionNote: "the bridge" } });
    await apply([{ op: "update", type: "Segment", id: song, rev: 1, fields: { workId: null, delivery: "SPOKEN" } }]);
    expect(await db.segment.findUniqueOrThrow({ where: { id: song }, select: { extent: true, portionNote: true } })).toEqual({ extent: "COMPLETE", portionNote: null });
    // A recitation (spoken, with a work) keeps its extent.
    await apply([{ op: "create", type: "Segment", fields: { setId, sortKey: "t", workId, delivery: "SPOKEN", extent: "PARTIAL" } }]);
    expect((await db.segment.findFirstOrThrow({ where: { setId, sortKey: "t" } })).extent).toBe("PARTIAL");
  });

  it("the editor's event and how sure the place and status are save through the agent's path (HSA-350)", async () => {
    const showId = await addShow({ slug: "1984-05-08", year: 1984 });
    const kindId = async (name: string) => (await db.eventKind.findUniqueOrThrow({ where: { name } })).id;
    const [festival, benefit] = [await kindId("festival"), await kindId("benefit")];
    /** The edits the show editor builds from the stored show and a patch of its fields. */
    const editorEdits = async (patch: Partial<ShowDraft>): Promise<Edit[]> => {
      const data = (await getShowEditData(showId))!;
      const base = draftOfData(data);
      const work = { ...base, show: { ...base.show, fields: { ...base.show.fields, ...patch } } };
      return buildChanges(base, work, data.setTypes).flatMap((change) => change.edits) as unknown as Edit[];
    };
    const stored = () => db.show.findUniqueOrThrow({ where: { id: showId }, select: { eventName: true, eventKindId: true, placeCertainty: true, statusCertainty: true } });

    await apply(await editorEdits({ eventName: " Invented Festival ", eventKindId: festival, placeCertainty: "PROBABLE", statusCertainty: "POSSIBLE" }));
    expect(await stored()).toEqual({ eventName: "Invented Festival", eventKindId: festival, placeCertainty: "PROBABLE", statusCertainty: "POSSIBLE" });
    // The editor opens with what the save stored.
    expect((await getShowEditData(showId))!.facts).toMatchObject({ eventName: "Invented Festival", eventKindId: festival, placeCertainty: "PROBABLE", statusCertainty: "POSSIBLE" });
    await apply(await editorEdits({ eventKindId: benefit, statusCertainty: "UNKNOWN" }));
    expect(await stored()).toMatchObject({ eventKindId: benefit, statusCertainty: "UNKNOWN" });
    // Rule 10 holds on this path too: a kind with no name is refused.
    await refuses(await editorEdits({ eventName: "" }), "event kind");
    await apply(await editorEdits({ eventName: "", eventKindId: null, placeCertainty: "CONFIRMED", statusCertainty: "CONFIRMED" }));
    expect(await stored()).toEqual({ eventName: null, eventKindId: null, placeCertainty: "CONFIRMED", statusCertainty: "CONFIRMED" });
  });

  it("the record footer's page text and public mark save through the agent's path, on the show, a set and a segment (HSA-351)", async () => {
    const showId = await addShow({ slug: "1984-05-09", year: 1984, month: 5, day: 9 });
    const setId = await addSet(showId, await setTypeId());
    const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
    const segmentId = await addSegment(setId, "m", { workId });
    type Page = { pageText: string; publicMark: boolean };
    /** The edits the show editor builds when its three record footers change. */
    const editorEdits = async (show: Page, set: Page, segment: Page): Promise<Edit[]> => {
      const data = (await getShowEditData(showId))!;
      const base = draftOfData(data);
      const work = {
        ...base,
        show: { ...base.show, fields: { ...base.show.fields, ...show } },
        sets: base.sets.map((s) => ({ ...s, ...set, segments: s.segments.map((g) => ({ ...g, values: { ...g.values, ...segment } })) })),
      };
      const changes = buildChanges(base, work, data.setTypes);
      expect(changes.map((change) => change.error)).toEqual([undefined, undefined, undefined]);
      return changes.flatMap((change) => change.edits) as unknown as Edit[];
    };
    const stored = async () => {
      const rows = await db.entity.findMany({ where: { id: { in: [showId, setId, segmentId] } }, select: { id: true, pageText: true, isPublic: true } });
      const of = (id: number) => rows.find((r) => r.id === id)!;
      return [of(showId), of(setId), of(segmentId)].map(({ pageText, isPublic }) => ({ pageText, isPublic }));
    };

    await apply(
      await editorEdits(
        { pageText: " The show's *own* words. ", publicMark: false },
        { pageText: "Words for the set.", publicMark: false },
        { pageText: "Words for the row.", publicMark: false },
      ),
    );
    expect(await stored()).toEqual([
      { pageText: "The show's *own* words.", isPublic: false },
      { pageText: "Words for the set.", isPublic: false },
      { pageText: "Words for the row.", isPublic: false },
    ]);
    // The editor opens with what the save stored.
    const data = (await getShowEditData(showId))!;
    expect(data.facts).toMatchObject({ pageText: "The show's *own* words.", publicMark: false });
    expect(data.sets[0]).toMatchObject({ pageText: "Words for the set.", publicMark: false });
    expect(data.sets[0].segments[0]).toMatchObject({ pageText: "Words for the row.", publicMark: false });

    // Cleared and public again: the page text is none.
    const cleared = { pageText: "", publicMark: true };
    await apply(await editorEdits(cleared, cleared, cleared));
    expect(await stored()).toEqual([
      { pageText: null, isPublic: true },
      { pageText: null, isPublic: true },
      { pageText: null, isPublic: true },
    ]);
  });

  it("notes and mentions on a bill row, a lineup entry and a singer entry save, reload and go with the entry (HSA-352)", async () => {
    const showId = await addShow({ slug: "1984-05-10", year: 1984, month: 5, day: 10 });
    const setId = await addSet(showId, await setTypeId());
    const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
    const segmentId = await addSegment(setId, "m", { workId });
    const person = async (key: string, name: string) => (await db.person.create({ data: { id: await entity("PERSON"), key, name } })).id;
    const [act, guest, singer, named] = [await person("invented-act", "Invented Act"), await person("invented-guest", "Invented Guest"), await person("invented-singer", "Invented Singer"), await person("invented-named", "Invented Named")];
    const billId = (await db.billEntry.create({ data: { id: await entity("BILL_ENTRY"), showId, actPersonId: act, role: "OPENER", position: 1 } })).id;
    const lineupId = (await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), showId, personId: guest } })).id;
    const vocalId = (await db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId, personId: singer, role: "HARMONY" } })).id;
    const keys = [`bill-${billId}`, `lu-${lineupId}`, `vo-${vocalId}`];
    const ids = [billId, lineupId, vocalId];
    const kindId = (await db.referenceKind.findFirstOrThrow({ orderBy: { id: "asc" } })).id;

    /** The edits the show editor builds when `change` edits the stored show's draft. */
    const editorEdits = async (change: (doc: DraftDoc) => DraftDoc): Promise<Edit[]> => {
      const data = (await getShowEditData(showId))!;
      const base = draftOfData(data);
      const changes = buildChanges(base, change(base), data.setTypes);
      expect(changes.map((c) => c.error)).toEqual(changes.map(() => undefined));
      return changes.flatMap((c) => c.edits) as unknown as Edit[];
    };
    const panels = async () => (await getShowEditData(showId))!.panels;

    // A note and a mention on each entry.
    await apply(
      await editorEdits((doc) =>
        keys.reduce(
          (d, key, i) =>
            withPanel(d, key, (p, newKey) => {
              const made = addMention(addNote(p, newKey("note"), ` Invented note ${i}. `, true), newKey("ref"), kindId);
              return patchMention(made, made.mentions[0].key, { target: { id: named, label: "Invented Named" } });
            }),
          doc,
        ),
      ),
    );
    let stored = await panels();
    expect(keys.map((key) => stored[key].notes.map((n) => n.body))).toEqual([["Invented note 0."], ["Invented note 1."], ["Invented note 2."]]);
    expect(keys.map((key) => stored[key].mentions.map((m) => m.target?.id))).toEqual([[named], [named], [named]]);
    expect(await db.noteAttachment.count({ where: { entityId: { in: ids } } })).toBe(3);

    // Edit each note; remove the mention of the bill row.
    await apply(
      await editorEdits((doc) => {
        const edited = keys.reduce((d, key) => withPanel(d, key, (p) => patchNote(p, p.notes[0].key, { body: "Edited." })), doc);
        return withPanel(edited, keys[0], (p) => removeMention(p, p.mentions[0].key));
      }),
    );
    stored = await panels();
    expect(keys.map((key) => stored[key].notes.map((n) => n.body))).toEqual([["Edited."], ["Edited."], ["Edited."]]);
    expect(keys.map((key) => stored[key].mentions.length)).toEqual([0, 1, 1]);

    // The entry's own change lists in its panel, with its change number for Undo.
    await apply(await editorEdits((doc) => patchBill(doc, keys[0], { role: "HEADLINER" })));
    const changes = (await getShowEditData(showId))!.panels[keys[0]].facts.changes;
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ action: "changed", changesetId: expect.any(Number) });

    // Remove the note of the lineup entry: its Note goes too.
    await apply(await editorEdits((doc) => withPanel(doc, keys[1], (p) => removeNote(p, p.notes[0].key))));
    expect((await panels())[keys[1]].notes).toEqual([]);

    // Deleting the bill row and the singer entry takes their notes and mentions in the same save.
    const notesBefore = await db.note.count();
    await apply(await editorEdits((doc) => removeVocal(removeBill(doc, keys[0]), `seg-${segmentId}`, keys[2])));
    expect(await db.billEntry.count({ where: { id: billId } })).toBe(0);
    expect(await db.vocalEntry.count({ where: { id: vocalId } })).toBe(0);
    expect(await db.noteAttachment.count({ where: { entityId: { in: ids } } })).toBe(0);
    // The lineup entry stays, with its mention.
    expect(await db.reference.count({ where: { fromId: { in: ids } } })).toBe(1);
    expect(await db.reference.count({ where: { fromId: lineupId } })).toBe(1);
    expect(await db.note.count()).toBe(notesBefore - 2);
  });

  it("trims names, titles, note text and a portion note; a blank display name is none", async () => {
    await apply([
      { op: "create", type: "Band", fields: { name: "  Invented Band  ", displayName: "   " } },
      { op: "create", type: "Work", ref: "work", fields: { title: " Invented Song ", workKindId: await songWorkKind() } },
      { op: "create", type: "Note", ref: "note", fields: { body: "\n An invented remark. \n" } },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "note" }, entityId: { ref: "work" } } },
    ]);
    expect(await db.band.findFirstOrThrow({ select: { name: true, displayName: true } })).toEqual({ name: "Invented Band", displayName: null });
    expect((await db.work.findFirstOrThrow()).title).toBe("Invented Song");
    expect((await db.note.findFirstOrThrow()).body).toBe("An invented remark.");
    const setId = await addSet(await addShow({ slug: "1984-05-07", year: 1984, month: 5, day: 7 }), await setTypeId());
    const workId = (await db.work.findFirstOrThrow()).id;
    await apply([{ op: "create", type: "Segment", fields: { setId, sortKey: "m", workId, extent: "PARTIAL", portionNote: " the first verse " } }]);
    expect((await db.segment.findFirstOrThrow({ where: { setId } })).portionNote).toBe("the first verse");
  });
});
