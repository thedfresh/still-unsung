import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getPrisma } from "@/lib/db";
import { addCitation, editCitation, removeCitation, valuesOf, type CitationValues, type CitedBy } from "@/lib/citations/cite";
import { formatPreview } from "@/lib/changes/preview-format";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { dryRunUndo, undoAsAdmin } from "@/lib/data/changes/undo";
import { createShow } from "@/lib/data/shows/new-show";
import { deleteShow, showDeletePlan } from "@/lib/data/shows/delete-show";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import { BLANK_NEW_SHOW } from "@/lib/shows/new-show";
import { addUser } from "@/lib/data/users";
import type { CurrentUser } from "@/lib/roles";
import { getRecord } from "@/lib/data/records";
import { getShowEditData } from "@/lib/data/shows/edit";
import { showHistory } from "@/lib/data/shows/edit-history";
import { getLyricsEditData } from "@/lib/data/lyrics/editor";
import { getLyricsData } from "@/lib/data/lyrics/read";
import { addBasis, addVersion, draftOfLyrics, patchVersion, setDisplay, setGroomed } from "@/lib/lyrics/draft";
import { lyricsChanges, lyricsEdits } from "@/lib/lyrics/draft-changes";
import { LABELS_CHANGE_KEY } from "@/lib/lyrics/draft-place-changes";
import { draftRelabels, passageDeleteRefusal, patchPassage, rowsOfPassage } from "@/lib/lyrics/draft-places";
import { declareVariant, patchVariant, removeVariant, variantDeleteRefusal } from "@/lib/lyrics/draft-variants";
import { draftVariantsOf, joinedChanges, withLyricsPart } from "@/lib/drafts/joined";
import { buildActionEdits } from "@/lib/data/compound/actions";
import { convertRendition } from "@/lib/data/lyrics/rendition-variant";
import { promotionForm, savePromotion } from "@/lib/data/lyrics/promote";
import { promoteInputOf, setRendition, setRow, startChoices } from "@/lib/lyrics/promote-flow";
import { addExternalId, addMention, addNote, attachNote, patchExternalId, patchMention, patchNote, removeExternalId, removeMention, removeNote } from "@/lib/records/record-panel";
import { addRecording, patchRecording, removeRecording } from "@/lib/shows/draft-recordings";
import { findNotes, NOTE_SEARCH_LIMIT } from "@/lib/data/shows/note-search";
import { patchEntryPage } from "@/lib/shows/draft-entry-page";
import { draftOfData, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { addBill, patchBill, removeBill } from "@/lib/shows/draft-ops";
import { withPanel } from "@/lib/shows/draft-panels";
import { instrumentsAbove } from "@/lib/shows/draft-inherited";
import { entryOfPerson, patchEntry, removeEntry, setFacts, toggleAbsent } from "@/lib/shows/draft-lineup";
import { newBandNamed } from "@/lib/records/new-records";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { addVocal, removeVocal, setVocalDelivery, setVocalScope } from "@/lib/shows/draft-vocals";
import { addEntry, addRendition, patchRendition, setNotHeard, tickVariant } from "@/lib/shows/draft-lyrics";
import { workPassages } from "@/lib/data/picker";
import type { ShowDraft } from "@/lib/shows/edit-edits";
import { agentActor } from "../support/actors";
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

/**
 * A set with one song row on the show, and the show's three kinds of entry: a bill row, a lineup
 * entry and a singer entry of the row, each of a new invented person (`suffix` keeps keys apart).
 */
async function seedEntries(showId: number, suffix: string) {
  const setId = await addSet(showId, await setTypeId());
  const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
  const segmentId = await addSegment(setId, "m", { workId });
  const person = async (name: string) => (await db.person.create({ data: { id: await entity("PERSON"), key: `invented-${name}${suffix}`, name: `Invented ${name[0].toUpperCase()}${name.slice(1)}` } })).id;
  const [act, guest, singer] = [await person("act"), await person("guest"), await person("singer")];
  const billId = (await db.billEntry.create({ data: { id: await entity("BILL_ENTRY"), showId, actPersonId: act, role: "OPENER", position: 1 } })).id;
  const lineupId = (await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), showId, personId: guest } })).id;
  const vocalId = (await db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId, personId: singer, role: "HARMONY" } })).id;
  return { workId, segmentId, billId, lineupId, vocalId, keys: [`bill-${billId}`, `lu-${lineupId}`, `vo-${vocalId}`], ids: [billId, lineupId, vocalId] };
}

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
    const talkEdits = [{ op: "create", type: "Segment", fields: { setId, sortKey: "m", delivery: "SPOKEN", extent: "PARTIAL", portionNote: "the first verse" } }];
    // HSA-348: the preview says what the save drops, and does not block the apply.
    const preview = await previewChanges(agentId, { evidence, edits: talkEdits });
    expect(preview.notes).toEqual([`Set 1 of the show 1984-05-06: the segment is talk (spoken, with no work), which keeps no extent or portion note. The save drops the extent "PARTIAL" and the portion note "the first verse".`]);
    expect(formatPreview(preview)).toContain("NOTES (the save stores this differently from what you sent):");
    expect(preview.token).not.toBeNull();
    await apply(talkEdits);
    expect(await db.segment.findFirstOrThrow({ where: { setId, sortKey: "m" }, select: { extent: true, portionNote: true } })).toEqual({ extent: "COMPLETE", portionNote: null });
    // A stored song with a part noted turns into talk: the update clears what the row still holds.
    const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
    const song = await addSegment(setId, "p", { workId, extent: "PARTIAL" });
    await db.segment.update({ where: { id: song }, data: { portionNote: "the bridge" } });
    await apply([{ op: "update", type: "Segment", id: song, rev: 1, fields: { workId: null, delivery: "SPOKEN" } }]);
    expect(await db.segment.findUniqueOrThrow({ where: { id: song }, select: { extent: true, portionNote: true } })).toEqual({ extent: "COMPLETE", portionNote: null });
    // A recitation (spoken, with a work) keeps its extent.
    const recitation = [{ op: "create", type: "Segment", fields: { setId, sortKey: "t", workId, delivery: "SPOKEN", extent: "PARTIAL" } }];
    expect((await previewChanges(agentId, { evidence, edits: recitation })).notes).toBeUndefined();
    await apply(recitation);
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

  it("a new show from the admin show list and an agent's create Show give the same record (HSA-347)", async () => {
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Invented Band" } })).id;
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
    /** The stored show and its own record row, without what differs between any two new records. */
    const record = async (id: number) => {
      const row: Record<string, unknown> = await db.show.findUniqueOrThrow({ where: { id }, include: { entity: { select: { isPublic: true, pageText: true } } } });
      return Object.fromEntries(Object.entries(row).filter(([name]) => !["id", "slug", "createdAt", "updatedAt"].includes(name)));
    };
    const made = await createShow({ ...BLANK_NEW_SHOW, date: "1982-05-01", band: { id: bandId, label: "Invented Band" }, evidence }, async () => admin);
    if (made.status !== "saved") throw new Error(`not saved: ${JSON.stringify(made)}`);
    const fromForm = await record(made.showId);
    // The same date is free again for the agent's show, so neither needs an order on the date.
    expect((await undoAsAdmin(admin, made.changesetId)).status).toBe("undone");
    const showTypeId = (await db.showType.findUniqueOrThrow({ where: { name: "Public performance" } })).id;
    await apply([{ op: "create", type: "Show", fields: { dateYear: 1982, dateMonth: 5, dateDay: 1, bandId, showTypeId } }]);
    const agentShow = await db.show.findFirstOrThrow({ select: { id: true } });
    expect(await record(agentShow.id)).toEqual(fromForm);
    // A new show starts with the visibility module's default for a new record.
    expect(fromForm.entity).toEqual({ isPublic: NEW_RECORD_PANEL_FIELDS.publicMark, pageText: null });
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
    const { segmentId, billId, lineupId, vocalId, keys, ids } = await seedEntries(showId, "");
    const named = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-named", name: "Invented Named" } })).id;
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

    // The entry's own change lists in the History tab filtered to the entry (HSA-357), with its
    // notes and mentions saves too, by an agent, with its change number for Undo.
    await apply(await editorEdits((doc) => patchBill(doc, keys[0], { role: "HEADLINER" })));
    const changes = (await showHistory(showId, agentId, { who: "all", recordId: ids[0], offset: 0 }))!.entries;
    const newest = await db.changeset.findFirstOrThrow({ orderBy: { id: "desc" } });
    expect(changes[0]).toMatchObject({ changesetId: newest.id, author: "agent", applied: true });
    // Its note and mention, the note's edit with the mention's removal, and its own change.
    expect(changes).toHaveLength(3);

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

  it("a note and a mention an agent writes on a lineup entry and a singer entry show in the editor, which counts no change (HSA-352)", async () => {
    const showId = await addShow({ slug: "1984-06-11", year: 1984, month: 6, day: 11 });
    const setId = await addSet(showId, await setTypeId());
    const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
    const segmentId = await addSegment(setId, "m", { workId });
    const person = async (key: string, name: string) => (await db.person.create({ data: { id: await entity("PERSON"), key, name } })).id;
    const [guest, singer, named] = [await person("invented-guest-2", "Invented Guest"), await person("invented-singer-2", "Invented Singer"), await person("invented-named-2", "Invented Named")];
    const lineupId = (await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), showId, personId: guest } })).id;
    const vocalId = (await db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId, personId: singer, role: "HARMONY" } })).id;
    const kindId = (await db.referenceKind.findFirstOrThrow({ orderBy: { id: "asc" } })).id;

    // A plain agent edit: no editor is involved.
    await apply(
      [lineupId, vocalId].flatMap((id, i) => [
        { op: "create", type: "Note", ref: `n${i}`, fields: { body: `Agent note ${i}.` } },
        { op: "create", type: "NoteAttachment", fields: { noteId: { ref: `n${i}` }, entityId: id } },
        { op: "create", type: "Reference", fields: { fromId: id, toId: named, referenceKindId: kindId } },
      ]),
    );
    const data = (await getShowEditData(showId))!;
    expect([`lu-${lineupId}`, `vo-${vocalId}`].map((key) => data.panels[key].notes.map((n) => n.body))).toEqual([["Agent note 0."], ["Agent note 1."]]);
    expect([`lu-${lineupId}`, `vo-${vocalId}`].map((key) => data.panels[key].mentions.map((m) => m.target?.id))).toEqual([[named], [named]]);
    const base = draftOfData(data);
    expect(buildChanges(base, base, data.setTypes)).toEqual([]);

    // The singer entry's own change, an agent edit, lists in the History tab on the entry; the undo is checked, not run.
    await apply([{ op: "update", type: "VocalEntry", id: vocalId, rev: 1, fields: { role: "BACKING" } }]);
    const [latest] = (await showHistory(showId, agentId, { who: "agent", recordId: vocalId, offset: 0 }))!.entries;
    expect(latest).toMatchObject({ author: "agent", applied: true, changesetId: expect.any(Number) });
    const undo = await dryRunUndo(agentActor(agentId), latest.changesetId);
    expect(undo.messages).toEqual([]);
    expect(undo.readout).not.toBeNull();

    // Deleting a lineup entry that has a note takes the note, the mention and the entry, in one change.
    const doc = draftOfData((await getShowEditData(showId))!);
    const [removal] = buildChanges(doc, removeEntry(doc, "show", `lu-${lineupId}`), data.setTypes);
    expect(removal.lines).toContainEqual({ field: "Also deleted", before: "1 note, 1 mention", after: null });
    await apply(removal.edits as unknown as Edit[]);
    expect(await db.lineupEntry.count({ where: { id: lineupId } })).toBe(0);
    expect(await db.noteAttachment.count({ where: { entityId: lineupId } })).toBe(0);
    expect(await db.reference.count({ where: { fromId: lineupId } })).toBe(0);
    expect(await db.note.count({ where: { body: "Agent note 0." } })).toBe(0);
    expect(await db.note.count({ where: { body: "Agent note 1." } })).toBe(1);
  });

  it("a citation of who sang, on a singer entry's own record, saves through the editor's path (HSA-352)", async () => {
    const showId = await addShow({ slug: "1984-07-12", year: 1984, month: 7, day: 12 });
    const setId = await addSet(showId, await setTypeId());
    const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
    const segmentId = await addSegment(setId, "m", { workId });
    const singer = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-singer-3", name: "Invented Singer" } })).id;
    const vocalId = (await db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId, personId: singer, role: "HARMONY" } })).id;
    const { id: sourceId } = await db.source.findFirstOrThrow();
    const data = (await getShowEditData(showId))!;
    const base = draftOfData(data);
    const key = `vo-${vocalId}`;
    const work = withPanel(base, key, (p, newKey) => ({ ...p, citations: addCitation(p.citations, newKey("cite"), "SEGMENT_VOCALS", { by: { sourceId, recordingId: null, contributorId: null, label: "an invented source" }, place: "", citedOn: "", excerpt: "", note: "" }) }));
    const changes = buildChanges(base, work, data.setTypes);
    expect(changes.map((c) => c.error)).toEqual(changes.map(() => undefined));
    expect(changes).toHaveLength(1);
    await apply(changes.flatMap((c) => c.edits) as unknown as Edit[]);
    expect(await db.citation.count({ where: { entityId: vocalId, aspect: "SEGMENT_VOCALS" } })).toBe(1);
    expect((await getShowEditData(showId))!.panels[key].citations.map((c) => c.aspect)).toEqual(["SEGMENT_VOCALS"]);
  });

  it("each kind of citation saves with every field, at the show, a set and a row and on the whole record; it reloads, edits and goes (HSA-355)", async () => {
    const showId = await addShow({ slug: "1984-10-20", year: 1984, month: 10, day: 20 });
    const setId = await addSet(showId, await setTypeId());
    const segmentId = await addSegment(setId, "m", { workId: null });
    const recordingId = (await db.recording.create({ data: { id: await entity("RECORDING"), showId } })).id;
    const contributorId = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-taper", name: "Invented Taper" } })).id;
    const { id: sourceId } = await db.source.findFirstOrThrow();
    const data = (await getShowEditData(showId))!;
    expect(data.recordings).toEqual([{ id: recordingId, label: `recording #${recordingId}` }]);
    const base = draftOfData(data);
    const by = (over: Partial<CitedBy>): CitedBy => ({ sourceId: null, recordingId: null, contributorId: null, label: "invented", ...over });
    const values = (support: Partial<CitedBy>, place: string): CitationValues => ({ by: by(support), place, citedOn: "2026-12-04", excerpt: "the sentence as written", note: "clear" });
    const cite = (doc: DraftDoc, key: string, aspect: string | null, v: CitationValues) => withPanel(doc, key, (p, newKey) => ({ ...p, citations: addCitation(p.citations, newKey("cite"), aspect, v) }));
    let work = cite(base, "show", null, values({ sourceId }, "p. 1"));
    work = cite(work, `set-${setId}`, null, values({ recordingId }, "4:12"));
    work = cite(work, `seg-${segmentId}`, null, values({ contributorId }, ""));
    work = cite(work, `seg-${segmentId}`, "SEGMENT_EXTENT", values({ sourceId, contributorId }, "p. 2"));
    const changes = buildChanges(base, work, data.setTypes);
    // The review lists each one, a whole-record cite by its record.
    expect(changes.map((c) => c.title)).toEqual(["Citation of the whole of the show", "Citation of the whole of set 1", "Citation of the whole of row 1 of set 1", "Citation of how much of row 1 of set 1 was played"]);
    expect(changes.map((c) => c.error)).toEqual(changes.map(() => undefined));
    await apply(changes.flatMap((c) => c.edits) as unknown as Edit[]);
    const rows = await db.citation.findMany({ orderBy: { id: "asc" }, select: { entityId: true, aspect: true, sourceId: true, recordingId: true, contributorId: true, place: true, citedOn: true, excerpt: true, note: true } });
    const day = new Date("2026-12-04T00:00:00.000Z");
    const common = { citedOn: day, excerpt: "the sentence as written", note: "clear" };
    expect(rows).toEqual([
      { entityId: showId, aspect: null, sourceId, recordingId: null, contributorId: null, place: "p. 1", ...common },
      { entityId: setId, aspect: null, sourceId: null, recordingId, contributorId: null, place: "4:12", ...common },
      { entityId: segmentId, aspect: null, sourceId: null, recordingId: null, contributorId, place: null, ...common },
      { entityId: segmentId, aspect: "SEGMENT_EXTENT", sourceId, recordingId: null, contributorId, place: "p. 2", ...common },
    ]);

    // The editor reads every field back, and the reload counts no change.
    const reread = (await getShowEditData(showId))!;
    const setCite = reread.panels[`set-${setId}`].citations[0];
    expect(setCite).toMatchObject({ aspect: null, recordingId, place: "4:12", citedOn: "2026-12-04", excerpt: "the sentence as written", note: "clear" });
    const after = draftOfData(reread);
    expect(buildChanges(after, after, reread.setTypes)).toEqual([]);

    // An edit changes only what differs: the set's citation moves from the recording to the source, with no date.
    const edited = withPanel(after, `set-${setId}`, (p) => ({ ...p, citations: editCitation(p.citations, setCite.key, { ...valuesOf(setCite), by: by({ sourceId }), citedOn: "", excerpt: "" }) }));
    const [update] = buildChanges(after, edited, reread.setTypes);
    expect(update).toMatchObject({ kind: "changed", edits: [{ op: "update", type: "Citation", id: setCite.id, fields: { sourceId, recordingId: null, citedOn: null, excerpt: null } }] });
    await apply(update.edits as unknown as Edit[]);
    expect(await db.citation.findUniqueOrThrow({ where: { id: setCite.id! }, select: { sourceId: true, recordingId: true, citedOn: true, excerpt: true, place: true } })).toEqual({ sourceId, recordingId: null, citedOn: null, excerpt: null, place: "4:12" });

    // A removal deletes it.
    const again = draftOfData((await getShowEditData(showId))!);
    const showCite = again.panels.show.citations[0];
    const [removal] = buildChanges(again, withPanel(again, "show", (p) => ({ ...p, citations: removeCitation(p.citations, showCite.key) })), reread.setTypes);
    await apply(removal.edits as unknown as Edit[]);
    expect(await db.citation.count({ where: { entityId: showId } })).toBe(0);

    // A citation an agent writes, with its date and excerpt, shows in the editor as it is.
    await apply([{ op: "create", type: "Citation", fields: { entityId: showId, aspect: "SHOW_DATE", contributorId, citedOn: "2026-11-30", excerpt: "an agent's excerpt" } }]);
    expect((await getShowEditData(showId))!.panels.show.citations).toMatchObject([{ aspect: "SHOW_DATE", contributorId, citedOn: "2026-11-30", excerpt: "an agent's excerpt", place: "", note: "" }]);
  });

  it("a singer who is not known, a singer's passage or description and a singer's delivery save, reload, change and go (HSA-353)", async () => {
    const showId = await addShow({ slug: "1984-09-14", year: 1984, month: 9, day: 14 });
    const setId = await addSet(showId, await setTypeId());
    const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
    const passage = async (label: string) => (await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label } })).id;
    const [chorus, bridge] = [await passage("invented chorus"), await passage("invented bridge")];
    const segmentId = await addSegment(setId, "m", { workId });
    const singer = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-singer-5", name: "Invented Singer" } })).id;
    const seg = `seg-${segmentId}`;

    // The picker offers the work's passages, in the name sort, and no motif; the motif's label comes apart (HSA-394).
    await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label: "invented motif", kind: "MOTIF", motifKey: "invented-motif" } });
    const read = await workPassages(workId);
    expect(read.passages.map((p) => p.label)).toEqual(["invented bridge", "invented chorus"]);
    expect(read.motifs).toEqual([{ label: "invented motif", role: null }]);

    /** The changes the show editor builds when `change` edits the stored show's draft. */
    const editorChanges = async (change: (doc: DraftDoc) => DraftDoc) => {
      const data = (await getShowEditData(showId))!;
      const base = draftOfData(data);
      const changes = buildChanges(base, change(base), data.setTypes);
      expect(changes.map((c) => c.error)).toEqual(changes.map(() => undefined));
      return changes;
    };
    const edits = (changes: Awaited<ReturnType<typeof editorChanges>>) => changes.flatMap((c) => c.edits) as unknown as Edit[];
    const stored = () => db.vocalEntry.findMany({ where: { segmentId }, orderBy: { id: "asc" }, select: { personId: true, role: true, delivery: true, passageId: true, scopeNote: true } });

    // Set: an unknown singer on a described part, and a person on one passage with their own delivery.
    const made = await editorChanges((doc) => {
      let d = addVocal(doc, seg, null, "BACKING");
      d = setVocalScope(d, seg, "vo-new1", { note: " last chorus only " });
      d = addVocal(d, seg, { id: singer, label: "Invented Singer" }, "HARMONY");
      d = setVocalScope(d, seg, "vo-new2", { passage: { id: chorus, label: "invented chorus" } });
      return setVocalDelivery(d, seg, "vo-new2", "SPOKEN");
    });
    // The review lists each fact.
    expect(made.map((c) => c.lines.find((l) => l.field === "Scope")?.after)).toEqual(['"last chorus only"', "passage: invented chorus"]);
    expect(made[1].lines).toContainEqual({ field: "Delivery", before: null, after: "spoken" });
    await apply(edits(made));
    expect(await stored()).toEqual([
      { personId: null, role: "BACKING", delivery: null, passageId: null, scopeNote: "last chorus only" },
      { personId: singer, role: "HARMONY", delivery: "SPOKEN", passageId: chorus, scopeNote: null },
    ]);

    // Reload: the editor opens with them, and counts no change.
    const data = (await getShowEditData(showId))!;
    expect(data.sets[0].segments[0].vocals).toMatchObject([
      { personId: null, personName: null, role: "BACKING", delivery: null, passage: null, scopeNote: "last chorus only" },
      { personId: singer, role: "HARMONY", delivery: "SPOKEN", passage: { id: chorus, label: "invented chorus" }, scopeNote: null },
    ]);
    const base = draftOfData(data);
    expect(buildChanges(base, base, data.setTypes)).toEqual([]);
    const [unknownKey, singerKey] = data.sets[0].segments[0].vocals.map((v) => `vo-${v.id}`);

    // Change: the unknown singer to a passage, the person to the whole row with the row's delivery.
    await apply(edits(await editorChanges((doc) => setVocalDelivery(setVocalScope(setVocalScope(doc, seg, unknownKey, { passage: { id: bridge, label: "invented bridge" } }), seg, singerKey, null), seg, singerKey, null))));
    expect(await stored()).toEqual([
      { personId: null, role: "BACKING", delivery: null, passageId: bridge, scopeNote: null },
      { personId: singer, role: "HARMONY", delivery: null, passageId: null, scopeNote: null },
    ]);

    // An agent's scope note is trimmed on its path too.
    const [unknownId] = (await db.vocalEntry.findMany({ where: { segmentId }, orderBy: { id: "asc" }, select: { id: true } })).map((v) => v.id);
    const { rev } = await db.vocalEntry.findUniqueOrThrow({ where: { id: unknownId } });
    await apply([{ op: "update", type: "VocalEntry", id: unknownId, rev, fields: { passageId: null, scopeNote: "  the coda  " } }]);
    expect((await db.vocalEntry.findUniqueOrThrow({ where: { id: unknownId } })).scopeNote).toBe("the coda");

    // Remove: both entries go.
    await apply(edits(await editorChanges((doc) => removeVocal(removeVocal(doc, seg, unknownKey), seg, singerKey))));
    expect(await db.vocalEntry.count({ where: { segmentId } })).toBe(0);
  });

  it("a member's instruments, sings, counts as and how sure save, reload and clear at the show, a set and a song; a new band on the bill saves in the same changeset (HSA-354)", async () => {
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Invented Band" } })).id;
    const showId = await addShow({ slug: "1984-10-15", year: 1984, month: 10, day: 15, bandId });
    const setId = await addSet(showId, await setTypeId());
    const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
    const segmentId = await addSegment(setId, "m", { workId });
    const [guitar, organ] = [await db.instrument.create({ data: { name: "invented-guitar", displayName: "Invented guitar" } }), await db.instrument.create({ data: { name: "invented-organ", displayName: "Invented organ" } })];
    const memberId = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-member-6", name: "Invented Member" } })).id;
    const bandEntry = await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), bandId, personId: memberId, dateYear: 1980 } });
    await db.lineupInstrument.create({ data: { lineupEntryId: bandEntry.id, instrumentId: guitar.id } });
    const member = { id: memberId, label: "Invented Member" };
    const levels = ["show", `set-${setId}`, `seg-${segmentId}`];
    const parent = [{ showId }, { setId }, { segmentId }];

    const editorChanges = async (change: (doc: DraftDoc, data: ShowEditData) => DraftDoc) => {
      const data = (await getShowEditData(showId))!;
      const base = draftOfData(data);
      const changes = buildChanges(base, change(base, data), data.setTypes, null, [], data.instruments);
      expect(changes.map((c) => c.error)).toEqual(changes.map(() => undefined));
      return changes;
    };
    const edits = (changes: Awaited<ReturnType<typeof editorChanges>>) => changes.flatMap((c) => c.edits) as unknown as Edit[];
    const stored = async () =>
      (
        await db.lineupEntry.findMany({
          where: { personId: memberId, bandId: null },
          orderBy: { id: "asc" },
          select: { showId: true, setId: true, segmentId: true, absent: true, sings: true, certainty: true, memberOverride: true, instruments: { select: { instrumentId: true } } },
        })
      ).map(({ instruments, ...entry }): Record<string, unknown> => ({ ...Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== null)), instruments: instruments.map((i) => i.instrumentId) }));

    // The editor reads the member's instrument from the band, by ID too.
    expect((await getShowEditData(showId))!.lineupBands[0].members).toEqual([{ personId: memberId, name: "Invented Member", instruments: ["Invented guitar"], instrumentIds: [guitar.id] }]);

    // Set: at each level the member plays the organ, sings, counts as a guest and is probable.
    await apply(
      edits(
        await editorChanges((doc, data) =>
          levels.reduce(
            (d, level) => setFacts(d, level, member, instrumentsAbove(d, data.lineupBands, level, memberId), { instruments: [{ instrumentId: organ.id, id: null }], sings: true, memberOverride: "GUEST", certainty: "PROBABLE" }),
            doc,
          ),
        ),
      ),
    );
    const facts = { absent: false, sings: true, certainty: "PROBABLE", memberOverride: "GUEST", instruments: [organ.id] };
    expect(await stored()).toEqual(parent.map((p) => ({ ...p, ...facts })));

    // Reload: the editor opens with them at each level, and counts no change.
    const data = (await getShowEditData(showId))!;
    const reloaded = [data.lineup, data.sets[0].lineup, data.sets[0].segments[0].lineup];
    expect(reloaded.map((entries) => entries.map((e) => [e.sings, e.certainty, e.memberOverride, e.instruments.map((i) => i.instrumentId)]))).toEqual(levels.map(() => [[true, "PROBABLE", "GUEST", [organ.id]]]));
    const base = draftOfData(data);
    expect(buildChanges(base, base, data.setTypes, null, [], data.instruments)).toEqual([]);

    // Clear: each fact back to the default, at each level. The entries stay, plain.
    await apply(
      edits(
        await editorChanges((doc) =>
          levels.reduce((d, level) => setFacts(d, level, member, [], { instruments: [{ instrumentId: guitar.id, id: null }], sings: false, memberOverride: null, certainty: "CONFIRMED" }), doc),
        ),
      ),
    );
    expect(await stored()).toEqual(parent.map((p) => ({ ...p, absent: false, sings: false, certainty: "CONFIRMED", instruments: [guitar.id] })));

    // Absent, with how sure; then the entries go.
    await apply(edits(await editorChanges((doc) => levels.reduce((d, level) => patchEntry(toggleAbsent(d, level, member), level, entryOfPerson(d, level, memberId)!.key, { certainty: "POSSIBLE" }), doc))));
    expect((await stored()).map((e) => [e.absent, e.certainty])).toEqual(levels.map(() => [true, "POSSIBLE"]));
    await apply(edits(await editorChanges((doc) => levels.reduce((d, level) => removeEntry(d, level, entryOfPerson(d, level, memberId)!.key), doc))));
    expect(await stored()).toEqual([]);

    // A new band on the bill: the band and the bill entry save in one changeset.
    const band = newBandNamed("Invented Openers", []);
    const made = await editorChanges((doc) => addBill(doc, { kind: "band", id: band.id }, band.label, "OPENER", "CONFIRMED"));
    expect(made.map((c) => c.title)).toEqual(["New band: Invented Openers", "Bill: Invented Openers"]);
    const before = await db.changeset.count();
    await apply(edits(made));
    expect(await db.changeset.count()).toBe(before + 1);
    const opener = await db.band.findFirstOrThrow({ where: { name: "Invented Openers" } });
    expect(await db.billEntry.findMany({ where: { showId }, select: { actBandId: true, role: true } })).toEqual([{ actBandId: opener.id, role: "OPENER" }]);
    expect(opener.isHunterBand).toBe(false);
  });

  it("deleting an entry unlinks a note it shares with another record, and the note stays (HSA-352)", async () => {
    const showId = await addShow({ slug: "1984-08-13", year: 1984, month: 8, day: 13 });
    const guest = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-guest-4", name: "Invented Guest" } })).id;
    const lineupId = (await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), showId, personId: guest } })).id;
    await apply([
      { op: "create", type: "Note", ref: "n", fields: { body: "A shared remark." } },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: lineupId } },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: showId } },
    ]);
    const data = (await getShowEditData(showId))!;
    const doc = draftOfData(data);
    const [removal] = buildChanges(doc, removeEntry(doc, "show", `lu-${lineupId}`), data.setTypes);
    expect(removal.lines).toContainEqual({ field: "Also unlinked", before: "1 note, shared with another record", after: null });
    expect(removal.lines.some((l) => l.field === "Also deleted")).toBe(false);
    await apply(removal.edits as unknown as Edit[]);
    expect(await db.lineupEntry.count({ where: { id: lineupId } })).toBe(0);
    expect(await db.noteAttachment.count({ where: { entityId: lineupId } })).toBe(0);
    expect(await db.note.count({ where: { body: "A shared remark." } })).toBe(1);
    expect(await db.noteAttachment.count({ where: { entityId: showId } })).toBe(1);
  });

  it("an entry's page text and public mark, and a mention's date, note, page text, public mark and cite save, reload and clear (HSA-358)", async () => {
    const showId = await addShow({ slug: "1984-11-21", year: 1984, month: 11, day: 21 });
    const { workId, keys, ids } = await seedEntries(showId, "-5");
    const kindId = (await db.referenceKind.findFirstOrThrow({ orderBy: { id: "asc" } })).id;
    const { id: sourceId } = await db.source.findFirstOrThrow();
    /** The show editor's changes when `change` edits the stored show's draft; none has an error. */
    const editor = async (change: (doc: DraftDoc) => DraftDoc) => {
      const data = (await getShowEditData(showId))!;
      const base = draftOfData(data);
      const changes = buildChanges(base, change(base), data.setTypes, null, [], data.instruments, data.referenceKinds);
      expect(changes.map((c) => c.error)).toEqual(changes.map(() => undefined));
      return changes;
    };
    const save = async (change: (doc: DraftDoc) => DraftDoc) => apply((await editor(change)).flatMap((c) => c.edits) as unknown as Edit[]);
    const pages = async () => (await db.entity.findMany({ where: { id: { in: ids } }, orderBy: { id: "asc" }, select: { pageText: true, isPublic: true } }));

    // Each entry's record footer, and a new mention with every field.
    const filled = (doc: DraftDoc) => {
      const entries = keys.reduce((d, key, i) => patchEntryPage(d, key, { pageText: ` Invented entry text ${i}. `, publicMark: false }), doc);
      return withPanel(entries, "show", (p, newKey) => {
        const made = addMention(p, newKey("ref"), kindId);
        const fields = { target: { id: workId, label: "Invented Song" }, date: "1984-11", dateAsWritten: "Nov. '84", dateCertainty: "PROBABLE", note: " Second verse. ", pageText: "Mention words.", publicMark: false };
        return patchMention(made, made.mentions[0].key, fields);
      });
    };
    // The review lists each field.
    const review = await editor(filled);
    expect(review.filter((c) => keys.includes(c.key)).map((c) => c.lines.map((l) => l.field))).toEqual(keys.map(() => ["Page text", "Who sees it"]));
    expect(review.find((c) => c.title === "The mention of Invented Song on the show")!.lines.map((l) => [l.field, l.after])).toEqual([
      ["Kind", expect.any(String)],
      ["Record", "Invented Song"],
      ["How sure", "Confirmed"],
      ["Date", "1984-11"],
      ["Date as written", "Nov. '84"],
      ["How sure of the date", "Probable"],
      ["Note", "Second verse."],
      ["Page text", "Mention words."],
      ["Who sees it", "Private"],
    ]);
    await save(filled);
    expect(await pages()).toEqual(ids.map((_, i) => ({ pageText: `Invented entry text ${i}.`, isPublic: false })));
    const reference = await db.reference.findFirstOrThrow({ where: { fromId: showId }, include: { entity: true } });
    expect(reference).toMatchObject({ dateYear: 1984, dateMonth: 11, dateDay: null, dateAsWritten: "Nov. '84", dateCertainty: "PROBABLE", note: "Second verse.", entity: { pageText: "Mention words.", isPublic: false } });
    // The editor reloads what saved, and counts no change.
    let data = (await getShowEditData(showId))!;
    expect(data.panels.show.mentions[0]).toMatchObject({ date: "1984-11", dateAsWritten: "Nov. '84", dateCertainty: "PROBABLE", note: "Second verse.", pageText: "Mention words.", publicMark: false });
    expect(data.bill[0]).toMatchObject({ pageText: "Invented entry text 0.", publicMark: false });
    expect(await editor((doc) => doc)).toEqual([]);

    // The mention's cite mark cites its own record.
    const refKey = `ref-${reference.id}`;
    const by = { sourceId, recordingId: null, contributorId: null, label: "an invented source" };
    await save((doc) => withPanel(doc, refKey, (p, newKey) => ({ ...p, citations: addCitation(p.citations, newKey("cite"), null, { by, place: "p. 3", citedOn: "", excerpt: "", note: "" }) })));
    expect(await db.citation.count({ where: { entityId: reference.id } })).toBe(1);
    expect((await getShowEditData(showId))!.panels[refKey].citations.map((c) => c.place)).toEqual(["p. 3"]);

    // Each field clears.
    const cleared = { date: "", dateAsWritten: "", dateCertainty: "CONFIRMED", note: "", pageText: "", publicMark: true };
    await save((doc) => withPanel(keys.reduce((d, key) => patchEntryPage(d, key, { pageText: "", publicMark: true }), doc), "show", (p) => patchMention(p, p.mentions[0].key, cleared)));
    expect(await pages()).toEqual(ids.map(() => ({ pageText: null, isPublic: true })));
    expect(await db.reference.findUniqueOrThrow({ where: { id: reference.id }, include: { entity: true } })).toMatchObject({ dateYear: null, dateMonth: null, dateAsWritten: null, dateCertainty: "CONFIRMED", note: null, entity: { pageText: null, isPublic: true } });

    // A removed mention takes its citation with it.
    const [removal] = await editor((doc) => withPanel(doc, "show", (p) => removeMention(p, p.mentions[0].key)));
    expect(removal.lines).toContainEqual({ field: "Also deleted", before: "1 citation", after: null });
    await apply(removal.edits as unknown as Edit[]);
    expect(await db.reference.count({ where: { id: reference.id } })).toBe(0);
    expect(await db.citation.count({ where: { entityId: reference.id } })).toBe(0);
    data = (await getShowEditData(showId))!;
    expect(data.panels[refKey]).toBeUndefined();
  });

  it("the note search stops at its limit and reads % and _ as plain text (HSA-358)", async () => {
    const showId = await addShow({ slug: "1984-11-23", year: 1984, month: 11, day: 23 });
    await apply(
      Array.from({ length: NOTE_SEARCH_LIMIT + 2 }, (_, i) => [
        { op: "create", type: "Note", ref: `n${i}`, fields: { body: `Invented limit note ${i}` } },
        { op: "create", type: "NoteAttachment", fields: { noteId: { ref: `n${i}` }, entityId: showId } },
      ]).flat() as unknown as Edit[],
    );
    expect(await findNotes("limit note", showId)).toHaveLength(NOTE_SEARCH_LIMIT);
    // "%" and "_" are not wildcards: "li_it" and "100%" match nothing here.
    expect(await findNotes("li_it note", showId)).toEqual([]);
    expect(await findNotes("%%%", showId)).toEqual([]);
  });

  it("a note attached from elsewhere saves as a second attachment; both records show it (HSA-358)", async () => {
    const showId = await addShow({ slug: "1984-11-22", year: 1984, month: 11, day: 22 });
    const setId = await addSet(showId, await setTypeId());
    await apply([
      { op: "create", type: "Note", ref: "n", fields: { body: "An invented remark about the encore." } },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: showId } },
    ]);
    // The search finds the note by a part of its text, any case, with where it is attached.
    expect(await findNotes("ab", showId)).toEqual([]);
    const [found] = await findNotes("REMARK about", showId);
    expect(found).toMatchObject({ body: "An invented remark about the encore.", publicMark: false });
    expect(found.attachedTo).toHaveLength(1);

    const data = (await getShowEditData(showId))!;
    const base = draftOfData(data);
    const work = withPanel(base, `set-${setId}`, (p, newKey) => attachNote(p, newKey("note"), found));
    // Attaching the same note twice does nothing.
    expect(withPanel(work, `set-${setId}`, (p, newKey) => attachNote(p, newKey("note"), found)).panels[`set-${setId}`].notes).toHaveLength(1);
    const changes = buildChanges(base, work, data.setTypes);
    expect(changes.map((c) => [c.kind, c.title, c.lines])).toEqual([["new", 'The note "An invented remark about the encore." on set 1', [{ field: "Attached note", before: null, after: "An invented remark about the encore." }]]]);
    await apply(changes.flatMap((c) => c.edits) as unknown as Edit[]);
    expect(await db.note.count()).toBe(1);
    expect(await db.noteAttachment.count()).toBe(2);

    // Each record shows the note, and the other record it is attached to.
    const panels = (await getShowEditData(showId))!.panels;
    expect(panels.show.notes.map((n) => n.elsewhere)).toEqual([["set 1"]]);
    expect(panels[`set-${setId}`].notes.map((n) => n.body)).toEqual(["An invented remark about the encore."]);
    expect(panels[`set-${setId}`].notes[0].elsewhere).toHaveLength(1);
    // Detach stays as today: the set's copy goes, the note stays on the show.
    const again = draftOfData((await getShowEditData(showId))!);
    const detach = buildChanges(again, withPanel(again, `set-${setId}`, (p) => removeNote(p, p.notes[0].key)), data.setTypes);
    await apply(detach.flatMap((c) => c.edits) as unknown as Edit[]);
    expect(await db.note.count()).toBe(1);
    expect(await db.noteAttachment.count()).toBe(1);
  });

  it("trims names, titles, note text, a portion note and a summary; a blank display name or summary is none", async () => {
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
    // HSA-348: a summary is trimmed on the agent's path as the editor trims it; blanks are none.
    const talk = await addSegment(setId, "t", { workId: null, delivery: "SPOKEN" });
    await apply([{ op: "update", type: "Segment", id: talk, rev: 1, fields: { summary: "  Hunter tunes the guitar.  " } }]);
    expect((await db.segment.findUniqueOrThrow({ where: { id: talk } })).summary).toBe("Hunter tunes the guitar.");
    await apply([{ op: "update", type: "Segment", id: talk, rev: 2, fields: { summary: "   " } }]);
    expect((await db.segment.findUniqueOrThrow({ where: { id: talk } })).summary).toBeNull();
  });

  it("where a version's words are taken from sets, reloads, changes and clears through the agent's path; its book cannot be deleted (HSA-366)", async () => {
    const sourceId = (await db.source.findFirstOrThrow()).id;
    await apply([
      { op: "create", type: "Work", ref: "work", fields: { title: "Test Song", workKindId: await songWorkKind() } },
      { op: "create", type: "Version", fields: { workId: { ref: "work" }, name: "Book text", wordsFrom: "BOOK", wordsSourceId: sourceId, wordsPlace: " p. 12 " } },
    ]);
    const { id: workId } = await db.work.findFirstOrThrow({ where: { title: "Test Song" } });
    const { id } = await db.version.findFirstOrThrow({ where: { workId } });
    const reload = async () => {
      const row = await getRecord("Version", { id });
      return { wordsFrom: row.wordsFrom, wordsSourceId: row.wordsSourceId, wordsPlace: row.wordsPlace, rev: row.rev as number };
    };
    expect(await reload()).toEqual({ wordsFrom: "BOOK", wordsSourceId: sourceId, wordsPlace: "p. 12", rev: 1 });

    // The book's delete is refused, and the refusal names the version.
    const { rev } = await db.source.findUniqueOrThrow({ where: { id: sourceId } });
    await refuses([{ op: "delete", type: "Source", id: sourceId, rev }], `Version ${id}`);

    await apply([{ op: "update", type: "Version", id, rev: 1, fields: { wordsFrom: "PERFORMANCES", wordsSourceId: null, wordsPlace: null } }]);
    expect(await reload()).toEqual({ wordsFrom: "PERFORMANCES", wordsSourceId: null, wordsPlace: null, rev: 2 });
    await apply([{ op: "update", type: "Version", id, rev: 2, fields: { wordsFrom: null } }]);
    expect(await reload()).toEqual({ wordsFrom: null, wordsSourceId: null, wordsPlace: null, rev: 3 });
  });

  it("a passage that two rows use cannot be deleted; both routes list the rows by date, band and song (HSA-367)", async () => {
    const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Test Song", workKindId: await songWorkKind() } })).id;
    const verse = (await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label: "verse 1" } })).id;
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Test Band" } })).id;
    // The later show is made first: the refusal lists the rows in show order.
    for (const day of [15, 14]) {
      const setId = await addSet(await addShow({ slug: `1981-03-${day}`, year: 1981, month: 3, day, bandId }), await setTypeId());
      const segmentId = await addSegment(setId, "m", { workId });
      await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId, position: 1, passageId: verse } });
    }
    const edits = [{ op: "delete", type: "Passage", id: verse, rev: 1, withParts: true }];
    const words = 'Passage "verse 1" cannot be deleted. 2 rows use it:\n1981-03-14 · Test Band · Test Song\n1981-03-15 · Test Band · Test Song\nTake it off those rows first';
    await refuses(edits, words);
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
    await expect(saveAdminChanges({ edits, evidence }, async () => admin)).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining(words) });
  });

  it("a recording with every field and the outside IDs of the show and a recording save, reload, change and go through the editor's path (HSA-360)", async () => {
    const showId = await addShow({ slug: "1984-05-12", year: 1984, month: 5, day: 12 });
    const taperId = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-taper", name: "Invented Taper" } })).id;
    const [sbd, aud] = await Promise.all(["SBD", "AUD"].map(async (name) => (await db.recordingType.findUniqueOrThrow({ where: { name } })).id));
    const systems = await db.linkSystem.findMany({ orderBy: { id: "asc" }, take: 2, select: { id: true, name: true } });
    /** Build the editor's changes from the stored show and `change`, and save them as the agent. */
    const save = async (change: (doc: DraftDoc, data: ShowEditData) => DraftDoc) => {
      const data = (await getShowEditData(showId))!;
      const base = draftOfData(data);
      const changes = buildChanges(base, change(base, data), data.setTypes, null, [], [], data.referenceKinds, [], data.linkSystems);
      expect(changes.map((c) => c.error)).toEqual(changes.map(() => undefined));
      await apply(changes.flatMap((c) => c.edits) as unknown as Edit[]);
      return changes;
    };
    const stored = () =>
      db.recording.findMany({ where: { showId }, orderBy: { id: "asc" }, select: { recordingTypeId: true, taperId: true, lengthMinutes: true, inCirculation: true, featured: true, featuredText: true, source: true, recommended: true, showPlayer: true, entity: { select: { pageText: true, isPublic: true } } } });
    const idsOf = async (entityId: number) => (await db.externalId.findMany({ where: { entityId }, orderBy: { id: "asc" }, select: { linkSystemId: true, value: true } })).map((e) => [e.linkSystemId, e.value]);

    // Add a recording with every field, and an outside ID of the show.
    await save((doc) => {
      const added = addRecording(doc);
      const key = added.recordings!.at(-1)!.key;
      const filled = patchRecording(added, key, { recordingTypeId: sbd, typeLabel: "SBD", taper: { id: taperId, label: "Invented Taper" }, length: "88", inCirculation: false, featured: true, featuredText: "A clear tape.", source: "Invented source.", recommended: true, showPlayer: true, pageText: "About the tape.", publicMark: false });
      return withPanel(filled, "show", (p, newKey) => patchExternalId(addExternalId(p, newKey("external"), systems[0].id), "external-new2", { value: "inv-show-1984" }));
    });
    expect(await stored()).toEqual([{ recordingTypeId: sbd, taperId, lengthMinutes: 88, inCirculation: false, featured: true, featuredText: "A clear tape.", source: "Invented source.", recommended: true, showPlayer: true, entity: { pageText: "About the tape.", isPublic: false } }]);
    expect(await idsOf(showId)).toEqual([[systems[0].id, "inv-show-1984"]]);

    // The editor opens with what the save stored; a reload is no change.
    const data = (await getShowEditData(showId))!;
    const recordingId = data.recordingRows[0].id;
    expect(data.recordingRows[0]).toMatchObject({ recordingTypeId: sbd, taper: { id: taperId, label: "Invented Taper" }, lengthMinutes: 88, featuredText: "A clear tape.", source: "Invented source.", recommended: true, showPlayer: true, pageText: "About the tape.", publicMark: false, citedAt: [], evidenceOf: 0 });
    expect(data.panels.show.externalIds!.map((e) => e.value)).toEqual(["inv-show-1984"]);
    expect(buildChanges(draftOfData(data), draftOfData(data), data.setTypes, null, [], [], data.referenceKinds, [], data.linkSystems)).toEqual([]);

    // Edit every field, edit the show's outside ID, and give the recording two outside IDs and a note.
    await save((doc) => {
      let next = patchRecording(doc, `rec-${recordingId}`, { recordingTypeId: aud, typeLabel: "AUD", taper: null, length: "", inCirculation: true, featured: false, featuredText: "", source: "", recommended: false, showPlayer: false, pageText: "", publicMark: true });
      next = withPanel(next, "show", (p) => patchExternalId(p, p.externalIds![0].key, { linkSystemId: systems[1].id, value: "inv-show-b" }));
      next = withPanel(next, `rec-${recordingId}`, (p, newKey) => addNote(addExternalId(addExternalId(p, newKey("external"), systems[0].id), newKey("external"), systems[1].id), newKey("note"), "Invented tape note.", true));
      return withPanel(next, `rec-${recordingId}`, (p) => ({ ...p, externalIds: p.externalIds!.map((e, i) => ({ ...e, value: `inv-tape-${i + 1}` })) }));
    });
    expect(await stored()).toEqual([{ recordingTypeId: aud, taperId: null, lengthMinutes: null, inCirculation: true, featured: false, featuredText: null, source: null, recommended: false, showPlayer: false, entity: { pageText: null, isPublic: true } }]);
    expect(await idsOf(showId)).toEqual([[systems[1].id, "inv-show-b"]]);
    expect(await idsOf(recordingId)).toEqual([[systems[0].id, "inv-tape-1"], [systems[1].id, "inv-tape-2"]]);
    // The History tab finds both saves on the recording: its create, then its fields and outside IDs.
    expect((await showHistory(showId, agentId, { who: "all", recordId: recordingId, offset: 0 }))!.total).toBe(2);

    // Remove one outside ID of the recording and the show's.
    await save((doc) => withPanel(withPanel(doc, "show", (p) => removeExternalId(p, p.externalIds![0].key)), `rec-${recordingId}`, (p) => removeExternalId(p, p.externalIds![0].key)));
    expect(await idsOf(showId)).toEqual([]);
    expect(await idsOf(recordingId)).toEqual([[systems[1].id, "inv-tape-2"]]);

    // The agent's path refuses a length the editor refuses, in the same words as the database rule.
    for (const lengthMinutes of [0, -5, 100001]) {
      await refuses([{ op: "update", type: "Recording", id: recordingId, rev: (await db.recording.findUniqueOrThrow({ where: { id: recordingId } })).rev, fields: { lengthMinutes } }], "a recording's length is a whole number of minutes, from 1 to 100000");
    }

    // A citation names the recording: the editor says where, and the delete cannot save.
    const setId = await addSet(showId, await setTypeId());
    const cited = await db.citation.create({ data: { entityId: setId, aspect: null, recordingId } });
    const blocked = (await getShowEditData(showId))!;
    expect(blocked.recordingRows[0].citedAt).toEqual(["set 1"]);
    const refused = buildChanges(draftOfData(blocked), removeRecording(draftOfData(blocked), `rec-${recordingId}`), blocked.setTypes);
    expect(refused[0].error).toBe("This recording cannot be deleted: 1 citation names it (set 1). Remove the citations first.");
    await db.citation.delete({ where: { id: cited.id } });

    // Delete it: its outside ID and its note go with it.
    const [removal] = await save((doc) => removeRecording(doc, `rec-${recordingId}`));
    expect(removal.lines).toContainEqual({ field: "Also deleted", before: "1 note, 1 outside ID", after: null });
    expect(await db.recording.count({ where: { showId } })).toBe(0);
    expect(await db.externalId.count({ where: { entityId: recordingId } })).toBe(0);
    expect(await db.note.count()).toBe(0);
  });

  it("the same version edit gives the same rows through the lyric page's draft and through the agent (HSA-369)", async () => {
    const sourceId = (await db.source.findFirstOrThrow()).id;
    const personId = (await db.person.create({ data: { id: await entity("PERSON"), name: "Test Writer", key: "test-writer" } })).id;
    const kindId = (await db.evidenceKind.findFirstOrThrow({ where: { name: "published text" } })).id;
    const newWork = async (title: string) => {
      const id = (await db.work.create({ data: { id: await entity("WORK"), title, workKindId: await songWorkKind() } })).id;
      const book = (await db.version.create({ data: { id: await entity("VERSION"), workId: id, name: "Book text" } })).id;
      await db.work.update({ where: { id }, data: { displayVersionId: book } });
      return { id, book };
    };
    const [byDraft, byAgent] = [await newWork("Test Song"), await newWork("Test Song Two")];
    const facts = { displayName: "Sung", date: "1981-03", dateCertainty: "PROBABLE", wordsFrom: "BOOK" as const, wordsSource: { id: sourceId, label: "Synthetic notebook" }, wordsPlace: "p. 12", wordingReviewed: true };

    // The lyric page: a new version based on the book text, made the standard; the book text edited.
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
    const data = (await getLyricsEditData(byDraft.id))!;
    const base = draftOfLyrics(data);
    const made = addVersion(base, "WORDS");
    let doc = patchVersion(made.doc, made.key, { name: "Sung text", ...facts, changedBy: { id: personId, label: "Test Writer" }, evidenceKindId: kindId });
    doc = setDisplay(addBasis(doc, made.key, `ver-${byDraft.book}`), made.key);
    doc = patchVersion(doc, `ver-${byDraft.book}`, { wordingPublic: true });
    const edits = lyricsEdits(lyricsChanges(base, doc, { evidenceKinds: data.evidenceKinds, referenceKinds: data.referenceKinds }));
    expect((await saveAdminChanges({ edits, evidence }, async () => admin)).status).toBe("saved");

    // The agent: the same edits, written by hand in the MCP tools' shape.
    await apply([
      {
        op: "create",
        type: "Version",
        ref: "sung",
        fields: { workId: byAgent.id, name: "Sung text", versionOf: "WORDS", displayName: "Sung", dateYear: 1981, dateMonth: 3, dateCertainty: "PROBABLE", changedById: personId, evidenceKindId: kindId, wordsFrom: "BOOK", wordsSourceId: sourceId, wordsPlace: "p. 12", wordingReviewed: true },
      },
      { op: "update", type: "Version", id: byAgent.book, rev: 1, fields: { wordingPublic: true } },
      { op: "create", type: "VersionBasis", fields: { versionId: { ref: "sung" }, basedOnId: byAgent.book } },
      { op: "update", type: "Work", id: byAgent.id, rev: 1, fields: { displayVersionId: { ref: "sung" } } },
    ]);

    const rowsOf = async (workId: number) => {
      const work = await db.work.findUniqueOrThrow({ where: { id: workId }, select: { rev: true, displayVersion: { select: { name: true } } } });
      const versions = await db.version.findMany({
        where: { workId },
        orderBy: { id: "asc" },
        omit: { id: true, workId: true, createdAt: true, updatedAt: true },
        include: { entity: { select: { isPublic: true, pageText: true } }, basedOn: { select: { rev: true, basedOn: { select: { name: true } } } } },
      });
      return { work, versions };
    };
    expect(await rowsOf(byDraft.id)).toEqual(await rowsOf(byAgent.id));
    expect((await rowsOf(byDraft.id)).work.displayVersion?.name).toBe("Sung text");
  });

  /** A work whose standard version sings verse 1, the chorus, verse 2, the chorus and verse 3. */
  async function lyricWork(title: string) {
    const id = (await db.work.create({ data: { id: await entity("WORK"), title, workKindId: await songWorkKind() } })).id;
    const book = (await db.version.create({ data: { id: await entity("VERSION"), workId: id, name: "Book text" } })).id;
    await db.work.update({ where: { id }, data: { displayVersionId: book } });
    const passage = async (label: string, role: "VERSE" | "CHORUS") => (await db.passage.create({ data: { id: await entity("PASSAGE"), workId: id, label, role } })).id;
    const [v1, chorus, v2, v3] = [await passage("verse 1", "VERSE"), await passage("chorus", "CHORUS"), await passage("verse 2", "VERSE"), await passage("verse 3", "VERSE")];
    for (const [i, passageId] of [v1, chorus, v2, chorus, v3].entries()) {
      await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: book, position: i + 1, passageId, wording: `line one of place ${i + 1}` } });
    }
    return { id, book, v1, chorus, v2, v3 };
  }

  it("relabelling: the lyric page's draft and the agent's relabel_passages propose the same labels and leave the same passages (HSA-370)", async () => {
    const [byDraft, byAgent] = [await lyricWork("Test Song"), await lyricWork("Test Song Two")];
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };

    // The lyric page: verse 2 becomes a bridge. The draft proposes the labels that follow, in one change.
    const data = (await getLyricsEditData(byDraft.id))!;
    const base = draftOfLyrics(data);
    const doc = patchPassage(base, `pas-${byDraft.v2}`, { role: "BRIDGE" });
    const changes = lyricsChanges(base, doc, { evidenceKinds: data.evidenceKinds, referenceKinds: data.referenceKinds });
    const proposed = draftRelabels(base, doc).map(({ from, to }) => ({ from, to }));
    expect(changes.find((c) => c.key === LABELS_CHANGE_KEY)?.title).toBe("Labels: verse 2 becomes bridge; verse 3 becomes verse 2");
    expect((await saveAdminChanges({ edits: lyricsEdits(changes), evidence }, async () => admin)).status).toBe("saved");

    // The agent: the role change, then the relabel action, which builds the same renames.
    await apply([{ op: "update", type: "Passage", id: byAgent.v2, rev: 1, fields: { role: "BRIDGE" } }]);
    const edits = await buildActionEdits({ action: "relabel_passages", workId: byAgent.id });
    const labelOf = new Map((await db.passage.findMany({ where: { workId: byAgent.id } })).map((p) => [p.id, p.label]));
    expect(edits.map((e) => ({ from: labelOf.get(e.id as number), to: (e.fields as { label: string }).label }))).toEqual(proposed);
    const preview = await previewChanges(agentId, { evidence, edits });
    expect((await applyChanges(agentId, preview.token as string)).ok).toBe(true);

    const passagesOf = async (workId: number) => db.passage.findMany({ where: { workId }, orderBy: { id: "asc" }, select: { label: true, role: true } });
    expect(await passagesOf(byDraft.id)).toEqual(await passagesOf(byAgent.id));
    expect((await passagesOf(byDraft.id)).map((p) => p.label)).toEqual(["verse 1", "chorus", "bridge", "verse 2"]);
    // Nothing left to rename: the action says so.
    await expect(buildActionEdits({ action: "relabel_passages", workId: byAgent.id })).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("a passage that a row uses: the lyric page's greyed-out delete and the agent's refusal say the same words (HSA-370)", async () => {
    const work = await lyricWork("Test Song");
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Test Band" } })).id;
    const setId = await addSet(await addShow({ slug: "1981-03-14", year: 1981, month: 3, day: 14, bandId }), await setTypeId());
    const segmentId = await addSegment(setId, "m", { workId: work.id });
    await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId, position: 1, passageId: work.v3 } });
    await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId, passageId: work.v3, description: "sings line one of verse three twice" } });

    const data = (await getLyricsEditData(work.id))!;
    const doc = draftOfLyrics(data);
    const verse3 = doc.passages.find((p) => p.id === work.v3)!;
    const head = passageDeleteRefusal(doc, verse3, data.passages);
    const lines = rowsOfPassage(data.passages.find((p) => p.id === work.v3)).map((row) => row.line);
    expect(head).toBe('Passage "verse 3" cannot be deleted. 1 row uses it:');
    expect(lines).toEqual(["1981-03-14 · Test Band · Test Song"]);
    // The agent's delete, and the same delete sent from the page, are refused in those words.
    const words = `${head}\n${lines.join("\n")}\nTake it off those rows first`;
    const edits = [{ op: "delete", type: "Passage", id: work.v3, rev: 1, withParts: true }];
    await refuses(edits, words);
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
    await expect(saveAdminChanges({ edits, evidence }, async () => admin)).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining(words) });
  });

  it("a variant the agent makes loads on the lyric page; while a row ticks it, its move and its delete are refused in the same words on both routes (HSA-371)", async () => {
    const work = await lyricWork("Test Song");
    const other = (await db.version.create({ data: { id: await entity("VERSION"), workId: work.id, name: "Sung words" } })).id;
    // The agent: a variant of the book text that changes verse 2, in one call.
    await apply([
      { op: "create", type: "Variant", ref: "v", fields: { versionId: work.book, name: "Test change", description: "sings verse 2 another way" } },
      { op: "create", type: "VariantPassage", fields: { variantId: { ref: "v" }, passageId: work.v2, change: "CHANGED", wording: "line one of verse two, changed" } },
    ]);
    const variantId = (await db.variant.findFirstOrThrow()).id;

    // The page reads it under its version, with its passage, used at no show; the draft makes no change.
    let data = (await getLyricsEditData(work.id))!;
    expect(data.variants).toEqual([
      expect.objectContaining({ id: variantId, versionId: work.book, name: "Test change", usedAtWords: "used at no show", passages: [expect.objectContaining({ passageId: work.v2, change: "CHANGED", wording: "line one of verse two, changed" })] }),
    ]);
    expect(lyricsChanges(draftOfLyrics(data), draftOfLyrics(data), { evidenceKinds: data.evidenceKinds, referenceKinds: data.referenceKinds })).toEqual([]);

    // A row ticks it.
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Test Band" } })).id;
    const setId = await addSet(await addShow({ slug: "1981-03-14", year: 1981, month: 3, day: 14, bandId }), await setTypeId());
    const segmentId = await addSegment(setId, "m", { workId: work.id });
    await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: work.book } });
    await db.segmentVariant.create({ data: { id: await entity("SEGMENT_VARIANT"), segmentId, variantId } });
    data = (await getLyricsEditData(work.id))!;
    const base = draftOfLyrics(data);
    const line = data.variants[0].usedAt[0].line;
    expect(line).toBe("1981-03-14 · Test Band · set 1, row 1");

    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
    const pageEdits = (doc: ReturnType<typeof draftOfLyrics>) => lyricsEdits(lyricsChanges(base, doc, { evidenceKinds: [], referenceKinds: [] }));
    const bothRefuse = async (agentEdits: Edit[], pageDoc: ReturnType<typeof draftOfLyrics>, words: string) => {
      await refuses(agentEdits, words);
      await expect(saveAdminChanges({ edits: pageEdits(pageDoc), evidence }, async () => admin)).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining(words) });
    };

    // The move: the page sends the same update as the agent, and both get rule 29's words.
    expect(pageEdits(patchVariant(base, `var-${variantId}`, { versionKey: `ver-${other}` }))).toEqual([{ op: "update", type: "Variant", id: variantId, rev: 1, fields: { versionId: other } }]);
    await bothRefuse(
      [{ op: "update", type: "Variant", id: variantId, rev: 1, fields: { versionId: other } }],
      patchVariant(base, `var-${variantId}`, { versionKey: `ver-${other}` }),
      `Variant ${variantId} cannot move to another version: 1 row ticks it.\n${line}\nUntick it on those rows first.`,
    );
    // The delete: the page's greyed-out reason is the head of the save's refusal (rule 35).
    const head = variantDeleteRefusal(base.variants[0], data.variants);
    await bothRefuse([{ op: "delete", type: "Variant", id: variantId, rev: 1, withParts: true }], removeVariant(base, `var-${variantId}`), `${head}\n${line}\nUntick it on those rows first`);
    expect(await db.variant.count()).toBe(1);
  });

  it("a show's delete from the editor and an agent's delete Show with parts take the same records, and are refused in the same words (HSA-393)", async () => {
    const showId = await addShow({ slug: "1985-06-01", year: 1985, month: 6, day: 1 });
    const { workId, segmentId } = await seedEntries(showId, "-del");
    const recordingId = await entity("RECORDING");
    await db.recording.create({ data: { id: recordingId, showId } });
    await apply([{ op: "create", type: "Note", ref: "n", fields: { body: "Invented remark." } }, { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: segmentId } }]);
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
    /** The records a change deleted, by table and ID, in order. */
    const deleted = async (changesetId: number) =>
      (await db.changesetItem.findMany({ where: { changesetId, action: "DELETE" }, select: { tableName: true, recordId: true } })).map((i) => `${i.tableName}:${i.recordId}`).sort();
    const rev = async () => (await db.show.findUniqueOrThrow({ where: { id: showId } })).rev;

    const plan = (await showDeletePlan(showId))!;
    expect(plan.goes).toEqual(["1 set", "1 row", "1 bill row", "1 recording", "1 vocal entry", "1 lineup entry", "1 note"]);
    const fromEditor = await deleteShow({ showId, rev: plan.rev, evidence }, async () => admin);
    if (fromEditor.status !== "saved") throw new Error(`not saved: ${JSON.stringify(fromEditor)}`);
    const editorTook = await deleted(fromEditor.changesetId);
    expect((await undoAsAdmin(admin, fromEditor.changesetId)).status).toBe("undone");

    await apply([{ op: "delete", type: "Show", id: showId, rev: await rev(), withParts: true }]);
    const agentChange = await db.changeset.findFirstOrThrow({ where: { userId: agentId, status: "APPLIED" }, orderBy: { id: "desc" }, select: { id: true } });
    expect(await deleted(agentChange.id)).toEqual(editorTook);
    expect(await db.show.count()).toBe(0);
    expect((await undoAsAdmin(admin, agentChange.id)).status).toBe("undone");

    // A citation on a work outside the show names its recording: both routes refuse in rule 36's words.
    await db.citation.create({ data: { entityId: workId, recordingId } });
    const words = (await showDeletePlan(showId))!.refusal!;
    expect(words).toBe('The show of 1985-06-01 cannot be deleted: 1 citation names a recording of it (work "Invented Song"). Remove it first.');
    expect(await deleteShow({ showId, rev: await rev(), evidence }, async () => admin)).toEqual({ status: "blocked", messages: [words] });
    await refuses([{ op: "delete", type: "Show", id: showId, rev: await rev(), withParts: true }], words);
    expect(await db.show.count()).toBe(1);
  });

  it("the agent's ticks, passages covered and renditions reload in the show editor; another version's variant and a blank rendition are refused on both routes (HSA-372)", async () => {
    const work = await lyricWork("Test Song");
    const variant = async (versionId: number, name: string) => (await db.variant.create({ data: { id: await entity("VARIANT"), versionId, name } })).id;
    const sung = (await db.version.create({ data: { id: await entity("VERSION"), workId: work.id, name: "Sung words" } })).id;
    const [ours, theirs] = [await variant(work.book, "Test change"), await variant(sung, "Other change")];
    const setId = await addSet(await addShow({ slug: "1981-03-14", year: 1981, month: 3, day: 14 }), await setTypeId());
    const segmentId = await addSegment(setId, "m", { workId: work.id });
    await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: work.book } });
    const showId = (await db.set.findUniqueOrThrow({ where: { id: setId } })).showId;

    // The agent: a tick, verse 1 and the chorus covered, a new passage made on first use, and a rendition on the chorus, in one call.
    await apply([
      { op: "create", type: "SegmentVariant", fields: { segmentId, variantId: ours } },
      { op: "create", type: "PortionEntry", fields: { segmentId, position: 1, passageId: work.v1 } },
      { op: "create", type: "PortionEntry", ref: "chorus", fields: { segmentId, position: 2, passageId: work.chorus } },
      { op: "create", type: "Passage", ref: "coda", fields: { workId: work.id, label: "coda", role: "OTHER" } },
      { op: "create", type: "PortionEntry", fields: { segmentId, position: 3, passageId: { ref: "coda" } } },
      { op: "create", type: "Rendition", fields: { segmentId, passageId: work.chorus, portionEntryId: { ref: "chorus" }, change: "CHANGED", description: "sings the chorus line twice", wording: "line one of the chorus" } },
    ]);

    // The editor reads them, and counts no change.
    const data = (await getShowEditData(showId))!;
    const row = data.sets[0].segments[0];
    expect(row.variantTicks.map((t) => t.variant)).toEqual([{ id: ours, label: "Test change" }]);
    expect(row.portion.map((e) => e.passage.label)).toEqual(["verse 1", "chorus", "coda"]);
    expect(row.renditions).toMatchObject([{ description: "sings the chorus line twice", passage: { id: work.chorus, label: "chorus" }, portionEntryId: row.portion[1].id, change: "CHANGED", wording: "line one of the chorus" }]);
    const base = draftOfData(data);
    expect(buildChanges(base, base, data.setTypes)).toEqual([]);

    // Both routes: the editor's edits and the agent's get the same refusal.
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
    const seg = `seg-${segmentId}`;
    const editorEdits = (doc: DraftDoc) => buildChanges(base, doc, data.setTypes).flatMap((c) => c.edits) as unknown as Edit[];
    const bothRefuse = async (agentEdits: Edit[], doc: DraftDoc, words: string) => {
      await refuses(agentEdits, words);
      await expect(saveAdminChanges({ edits: editorEdits(doc), evidence }, async () => admin)).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining(words) });
    };
    // Rule 28: a tick of another version's variant.
    const otherTick = tickVariant(base, seg, { id: theirs, label: "Other change" }, true);
    expect(editorEdits(otherTick)).toEqual([{ op: "create", type: "SegmentVariant", ref: "tick-new1", fields: { segmentId, variantId: theirs } }]);
    await bothRefuse([{ op: "create", type: "SegmentVariant", fields: { segmentId, variantId: theirs } }], otherTick, 'ticks the variant "Other change", but a row ticks only variants of its own words version.');
    // Rule 30: a rendition with no description. The editor's review marks it, and the save refuses it all the same.
    const blank = patchRendition(addRendition(base, seg), seg, "rd-new1", { description: "  " });
    expect(buildChanges(base, blank, data.setTypes)[0].error).toBe("A rendition needs a description: say in a few words what changed.");
    await bothRefuse([{ op: "create", type: "Rendition", fields: { segmentId, description: "  " } }], blank, "has no description. Say in a few words what changed.");
    expect(await db.rendition.count()).toBe(1);
    expect(await db.segmentVariant.count()).toBe(1);
  });

  it("a variant declared from a row and ticked on it saves the same records through the joined draft and through one agent call with refs (HSA-373)", async () => {
    const work = await lyricWork("Test Song");
    const setId = await addSet(await addShow({ slug: "1981-03-14", year: 1981, month: 3, day: 14 }), await setTypeId());
    const [byEditor, byAgent] = [await addSegment(setId, "m", { workId: work.id }), await addSegment(setId, "n", { workId: work.id })];
    await db.segment.updateMany({ where: { id: { in: [byEditor, byAgent] } }, data: { wordsVersionId: work.book } });
    const showId = (await db.set.findUniqueOrThrow({ where: { id: setId } })).showId;
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };

    // The editor: the lyric page, opened from the first row, declares the variant in the show's draft; the row ticks it.
    const data = (await getShowEditData(showId))!;
    const lyrics = (await getLyricsEditData(work.id))!;
    const base = draftOfData(data);
    const made = declareVariant(draftOfLyrics(lyrics), `ver-${work.book}`);
    const part = { title: lyrics.title, base: draftOfLyrics(lyrics), work: patchVariant(made.doc, made.key, { name: "Test change", description: "sings line one another way" }), evidenceKinds: lyrics.evidenceKinds };
    const declared = withLyricsPart(base, work.id, part);
    const [variant] = draftVariantsOf(declared, work.id, work.book);
    const ticked = tickVariant(declared, `seg-${byEditor}`, { id: 0, label: variant.label }, true, variant.ref);
    const changes = joinedChanges(ticked, buildChanges(base, ticked, data.setTypes), data.referenceKinds);
    const editorEdits = changes.flatMap((c) => c.edits);
    expect(editorEdits).toEqual([
      { op: "create", type: "Variant", ref: "lyrics" + work.id + ":var-new1", fields: { versionId: work.book, name: "Test change", description: "sings line one another way" } },
      { op: "create", type: "SegmentVariant", ref: "tick-new1", fields: { segmentId: byEditor, variantId: { ref: "lyrics" + work.id + ":var-new1" } } },
    ]);
    const saved = await saveAdminChanges({ edits: editorEdits, evidence }, async () => admin);
    expect(saved.status).toBe("saved");

    // The agent: the same in one preview_changes, the tick naming the new variant by its ref.
    await apply([
      { op: "create", type: "Variant", ref: "change", fields: { versionId: work.book, name: "Test change", description: "sings line one another way" } },
      { op: "create", type: "SegmentVariant", fields: { segmentId: byAgent, variantId: { ref: "change" } } },
    ]);

    // The same records: two variants alike, each ticked by its row; both editors read them with no change.
    const variants = await db.variant.findMany({ where: { versionId: work.book }, orderBy: { id: "asc" }, select: { id: true, name: true, description: true } });
    expect(variants.map(({ name, description }) => ({ name, description }))).toEqual([
      { name: "Test change", description: "sings line one another way" },
      { name: "Test change", description: "sings line one another way" },
    ]);
    const again = (await getShowEditData(showId))!;
    expect(again.sets[0].segments.map((row) => row.variantTicks.map((t) => t.variant.id))).toEqual([[variants[0].id], [variants[1].id]]);
    const fresh = draftOfData(again);
    expect(joinedChanges(fresh, buildChanges(fresh, fresh, again.setTypes), again.referenceKinds)).toEqual([]);
    expect((await getLyricsEditData(work.id))!.variants.map((v) => v.usedAt.length)).toEqual([1, 1]);
  });

  it("a rendition made a variant: the lyric page's form and the agent's rendition_to_variant build the same edits and leave the same records (HSA-374)", async () => {
    const [byPage, byAgent] = [await lyricWork("Test Song"), await lyricWork("Test Song Two")];
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Test Band" } })).id;
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
    const taper = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-taper", name: "Invented Taper" } })).id;
    /** A row of the work on the book text with a rendition of verse 2 that cites its first known from. */
    const rendition = async (work: Awaited<ReturnType<typeof lyricWork>>, day: number) => {
      const setId = await addSet(await addShow({ slug: `1981-03-${day}`, year: 1981, month: 3, day, bandId }), await setTypeId());
      const segmentId = await addSegment(setId, "m", { workId: work.id });
      await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: work.book } });
      const id = (await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId, passageId: work.v2, change: "CHANGED", description: "sings verse 2 another way", wording: "line one of verse two, changed" } })).id;
      const citationId = (await db.citation.create({ data: { entityId: id, aspect: "RENDITION_FIRST_KNOWN_FROM", contributorId: taper, place: "set 1, row 1" } })).id;
      return { id, segmentId, citationId };
    };
    const [page, agent] = [await rendition(byPage, 14), await rendition(byAgent, 15)];
    const input = { name: "Test change" };

    // The same builder on both routes: the edits differ only by the records' IDs.
    const shape = (edits: Edit[], ids: Record<number, string>) => JSON.parse(JSON.stringify(edits, (key, value: unknown) => (key !== "rev" && typeof value === "number" && ids[value] ? ids[value] : value)));
    const pageEdits = await buildActionEdits({ action: "rendition_to_variant", renditionId: page.id, ...input });
    const agentEdits = await buildActionEdits({ action: "rendition_to_variant", renditionId: agent.id, ...input });
    expect(shape(pageEdits, { [page.id]: "rendition", [page.segmentId]: "row", [page.citationId]: "citation", [byPage.book]: "book", [byPage.v2]: "verse 2" })).toEqual(
      shape(agentEdits, { [agent.id]: "rendition", [agent.segmentId]: "row", [agent.citationId]: "citation", [byAgent.book]: "book", [byAgent.v2]: "verse 2" }),
    );

    // The page's Server Action saves through the admin's path; the agent previews and applies.
    expect((await convertRendition({ renditionId: page.id, ...input, evidence }, async () => admin)).status).toBe("saved");
    const preview = await previewChanges(agentId, { evidence, edits: agentEdits });
    expect((await applyChanges(agentId, preview.token as string)).ok).toBe(true);

    const stateOf = async (work: Awaited<ReturnType<typeof lyricWork>>) => {
      const data = (await getLyricsEditData(work.id))!;
      return {
        renditions: data.renditions.length,
        variants: data.variants.map((v) => ({ name: v.name, description: v.description, usedAt: v.usedAt.length, passages: v.passages.map((p) => ({ change: p.change, wording: p.wording })) })),
      };
    };
    expect(await stateOf(byPage)).toEqual(await stateOf(byAgent));
    expect(await stateOf(byPage)).toEqual({ renditions: 0, variants: [{ name: "Test change", description: "sings verse 2 another way", usedAt: 1, passages: [{ change: "CHANGED", wording: "line one of verse two, changed" }] }] });
    // A refusal reads the same on both routes: the page shows the builder's words.
    expect(await convertRendition({ renditionId: page.id, ...input, evidence }, async () => admin)).toEqual({ status: "blocked", messages: [`Rendition ${page.id} does not exist.`] });
    await expect(buildActionEdits({ action: "rendition_to_variant", renditionId: agent.id, ...input })).rejects.toMatchObject({ message: `Rendition ${agent.id} does not exist.` });

    // An existing variant must change the rendition's passage, on both routes, in the same words.
    const lacking = async (work: Awaited<ReturnType<typeof lyricWork>>, segmentId: number) => ({
      renditionId: (await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId, passageId: work.v2, change: "CHANGED" } })).id,
      existingVariantId: (await db.variant.create({ data: { id: await entity("VARIANT"), versionId: work.book, name: "Other change" } })).id,
    });
    const [onPage, onAgent] = [await lacking(byPage, page.segmentId), await lacking(byAgent, agent.segmentId)];
    const words = 'Variant "Other change" does not change the passage of the rendition. Choose a variant that does, or make a new variant.';
    expect(await convertRendition({ ...onPage, evidence }, async () => admin)).toEqual({ status: "blocked", messages: [words] });
    await expect(buildActionEdits({ action: "rendition_to_variant", ...onAgent })).rejects.toMatchObject({ code: "invalid_input", message: words });
  });

  it("a promotion: the lyric page's flow and the agent's promote_variants with the same choices build the same edits, leave the same records, and refuse in the same words (HSA-376)", async () => {
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Test Band" } })).id;
    /** A work with "first change" (verse 1), "second change" and "other change" (both verse 2); two rows tick the first two, one row the first only. */
    const promotable = async (title: string, day: number) => {
      const work = await lyricWork(title);
      const variant = async (name: string, passageId: number, wording: string) => {
        const id = (await db.variant.create({ data: { id: await entity("VARIANT"), versionId: work.book, name } })).id;
        await db.variantPassage.create({ data: { id: await entity("VARIANT_PASSAGE"), variantId: id, passageId, change: "CHANGED", wording } });
        return id;
      };
      const [first, second, other] = [await variant("first change", work.v1, "a new line for verse one"), await variant("second change", work.v2, "a new line for verse two"), await variant("other change", work.v2, "another line for verse two")];
      const showId = await addShow({ slug: `1981-03-${day}`, year: 1981, month: 3, day, bandId });
      const setId = await addSet(showId, await setTypeId());
      const row = async (key: string, ticks: number[]) => {
        const segmentId = await addSegment(setId, key, { workId: work.id });
        await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: work.book } });
        for (const variantId of ticks) await db.segmentVariant.create({ data: { id: await entity("SEGMENT_VARIANT"), segmentId, variantId } });
        return segmentId;
      };
      const rows = [await row("a", [first, second]), await row("b", [first, second]), await row("c", [first])];
      const recordingId = (await db.recording.create({ data: { id: await entity("RECORDING"), showId } })).id;
      return { ...work, first, second, other, rows, recordingId };
    };
    const [byPage, byAgent] = [await promotable("Test Song", 14), await promotable("Test Song Two", 15)];

    // The page: step 2 reads the form, with a recording of the full rows' show suggested at the first row.
    const form = await promotionForm([byPage.first, byPage.second]);
    expect(form.suggested).toEqual([{ recordingId: byPage.recordingId, place: "set 1, row 1", label: expect.stringContaining("set 1, row 1") }]);
    let choices = { ...startChoices([byPage.first, byPage.second], form.suggested), name: "Later words", standard: true };
    choices = setRendition(setRow(choices, byPage.rows[2], true), byPage.rows[2], byPage.v2, "sang the old verse two");
    const pageInput = promoteInputOf(form.source, choices);
    const agentAction = {
      action: "promote_variants" as const,
      variantIds: [byAgent.first, byAgent.second],
      version: { name: "Later words", recordings: [{ recordingId: byAgent.recordingId, place: "set 1, row 1" }], standard: true },
      choices: { [byAgent.rows[2]]: { move: true as const, renditions: [{ passageId: byAgent.v2, description: "sang the old verse two" }] } },
    };

    // The same builder on both routes: the edits differ only by the records' IDs, met in the same order.
    const shape = (edits: Edit[]) => {
      const tokens = new Map<string, string>();
      return JSON.parse(
        JSON.stringify(edits, (key, value: unknown) => {
          if (typeof value !== "number" || ["rev", "position"].includes(key)) return value;
          const at = `${key}:${value}`;
          if (!tokens.has(at)) tokens.set(at, `${key} ${tokens.size}`);
          return tokens.get(at);
        }),
      );
    };
    const pageEdits = await buildActionEdits({ action: "promote_variants", ...pageInput });
    const agentEdits = await buildActionEdits(agentAction);
    expect(shape(pageEdits)).toEqual(shape(agentEdits));

    // The save is pinned to the rows reviewed: other rows are refused, in the same words, on both routes.
    const stale = { full: [...pageInput.reviewed!.full, byPage.rows[2]], partial: [] };
    const staleRefusal = await savePromotion({ ...pageInput, reviewed: stale, evidence }, async () => admin);
    expect(staleRefusal).toEqual({ status: "blocked", messages: [expect.stringContaining("The rows changed since the review; look again.")] });
    await expect(buildActionEdits({ ...agentAction, reviewed: { full: [byAgent.rows[0], byAgent.rows[1], byAgent.rows[2]], partial: [] } })).rejects.toMatchObject({
      code: "invalid_input",
      message: (staleRefusal as { messages: string[] }).messages.join("\n"),
    });
    expect(await db.version.count({ where: { workId: byPage.id } })).toBe(1);

    // The page's Server Action saves through the admin's path; the agent previews and applies.
    const saved = await savePromotion({ ...pageInput, evidence }, async () => admin);
    expect(saved.status).toBe("saved");
    // One promotion is one changeset, and the lyric page's History data lists it once.
    const savedId = (saved as { changesetId: number }).changesetId;
    expect(await db.changeset.findMany({ where: { status: "APPLIED" }, select: { id: true } })).toEqual([{ id: savedId }]);
    expect((await getLyricsEditData(byPage.id))!.history.map((line) => line.changesetId)).toEqual([savedId]);
    const preview = await previewChanges(agentId, { evidence, edits: agentEdits });
    expect((await applyChanges(agentId, preview.token as string)).ok).toBe(true);

    const stateOf = async (work: Awaited<ReturnType<typeof promotable>>) => {
      const data = (await getLyricsEditData(work.id))!;
      const made = data.versions.find((v) => v.name === "Later words");
      return {
        standard: data.versions.find((v) => v.id === data.displayVersionId)?.name,
        made: made && { rows: made.uses.rows, wordsFrom: made.wordsFrom, places: made.places.map((p) => p.wording), basedOn: made.basedOn.length },
        variants: data.variants.map((v) => ({ name: v.name, usedAt: v.usedAt.length })),
        renditions: data.renditions.map((r) => r.description),
      };
    };
    expect(await stateOf(byPage)).toEqual(await stateOf(byAgent));
    expect(await stateOf(byPage)).toEqual({
      standard: "Later words",
      made: { rows: 3, wordsFrom: "PERFORMANCES", places: ["a new line for verse one", "line one of place 2", "a new line for verse two", "line one of place 4", "line one of place 5"], basedOn: 1 },
      variants: [
        { name: "first change", usedAt: 0 },
        { name: "second change", usedAt: 0 },
        { name: "other change", usedAt: 0 },
      ],
      renditions: ["sang the old verse two"],
    });
    expect(await db.citation.count({ where: { aspect: "VERSION_WORDING", recordingId: byPage.recordingId, place: "set 1, row 1" } })).toBe(1);

    // A second save of the same promotion makes no second version: the name is taken.
    const again = await savePromotion({ ...pageInput, evidence }, async () => admin);
    expect(again.status).toBe("blocked");
    expect(await db.version.count({ where: { workId: byPage.id } })).toBe(2);

    // One Undo of a promotion with `standard: true` brings the old standard version back, with the rows.
    expect((await undoAsAdmin(admin, (saved as { changesetId: number }).changesetId)).status).toBe("undone");
    const undone = (await getLyricsEditData(byPage.id))!;
    expect(undone.versions.find((v) => v.id === undone.displayVersionId)?.name).toBe("Book text");
    expect(undone.versions.map((v) => v.name)).toEqual(["Book text"]);
    expect((await db.segment.findMany({ where: { id: { in: byPage.rows } } })).every((r) => r.wordsVersionId === byPage.book)).toBe(true);

    // A refusal reads the same on both routes: two variants give verse 2 different words, with no choice.
    const clash = { variantIds: [byPage.second, byPage.other], version: { name: "Clashing words" } };
    const refusal = await savePromotion({ ...clash, evidence }, async () => admin);
    expect(refusal.status).toBe("blocked");
    await expect(buildActionEdits({ action: "promote_variants", variantIds: [byAgent.second, byAgent.other], version: { name: "Clashing words" } })).rejects.toMatchObject({
      code: "invalid_input",
      message: (refusal as { messages: string[] }).messages.join("\n"),
    });
  });

  it("a not-heard mark and the Lyrics groomed mark save from the editors and the agent, show in history, undo and read back through MCP (HSA-529)", async () => {
    const work = await lyricWork("Test Song");
    const showId = await addShow({ slug: "1981-03-14", year: 1981, month: 3, day: 14 });
    const segmentId = await addSegment(await addSet(showId, await setTypeId()), "m", { workId: work.id });
    const entryId = (await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId, position: 1, passageId: work.v1 } })).id;
    const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
    const admin: CurrentUser = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
    const marks = async () => (await db.portionEntry.findMany({ where: { segmentId }, orderBy: { position: "asc" }, select: { passageId: true, notHeard: true } })).map((e) => [e.passageId, e.notHeard]);

    // The show editor: verse 1 is not heard, and the chorus is added as not heard.
    const data = (await getShowEditData(showId))!;
    const base = draftOfData(data);
    const seg = `seg-${segmentId}`;
    const doc = addEntry(setNotHeard(base, seg, `pe-${entryId}`, true), seg, { ref: `p-${work.chorus}`, label: "chorus" }, true);
    const showEdits = buildChanges(base, doc, data.setTypes).flatMap((c) => c.edits) as unknown as Edit[];
    const shown = await saveAdminChanges({ edits: showEdits, evidence }, async () => admin);
    expect(shown.status).toBe("saved");
    expect(await marks()).toEqual([[work.v1, true], [work.chorus, true]]);
    // The editor reads them back and counts no change; the agent's get_record reads the mark.
    const reread = (await getShowEditData(showId))!;
    expect(reread.sets[0].segments[0].portion.map((e) => e.notHeard)).toEqual([true, true]);
    expect(buildChanges(draftOfData(reread), draftOfData(reread), reread.setTypes)).toEqual([]);
    expect(await getRecord("PortionEntry", { id: entryId })).toMatchObject({ notHeard: true });
    // The change lists in the History tab, on the segment, and its undo puts verse 1 back as heard.
    const [latest] = (await showHistory(showId, adminRow.id, { who: "all", recordId: segmentId, offset: 0 }))!.entries;
    expect(latest).toMatchObject({ changesetId: (shown as { changesetId: number }).changesetId, applied: true });
    expect((await undoAsAdmin(admin, latest.changesetId)).status).toBe("undone");
    expect(await marks()).toEqual([[work.v1, false]]);

    // The agent: the same mark through preview and apply.
    await apply([{ op: "update", type: "PortionEntry", id: entryId, rev: (await db.portionEntry.findUniqueOrThrow({ where: { id: entryId } })).rev, fields: { notHeard: true } }]);
    expect(await marks()).toEqual([[work.v1, true]]);

    // The lyric page: Lyrics groomed saves, reads back in get_lyrics and the agent's get_record, lists in history and undoes.
    const lyrics = (await getLyricsEditData(work.id))!;
    expect(lyrics.lyricsGroomed).toBe(false);
    const lyricBase = draftOfLyrics(lyrics);
    const labels = { evidenceKinds: lyrics.evidenceKinds, referenceKinds: lyrics.referenceKinds };
    const groomed = await saveAdminChanges({ edits: lyricsEdits(lyricsChanges(lyricBase, setGroomed(lyricBase, true), labels)), evidence }, async () => admin);
    expect(groomed.status).toBe("saved");
    expect((await getLyricsData(work.id, db))!.work.lyricsGroomed).toBe(true);
    expect(await getRecord("Work", { id: work.id })).toMatchObject({ lyricsGroomed: true });
    const after = (await getLyricsEditData(work.id))!;
    expect(after.lyricsGroomed).toBe(true);
    expect(after.history[0].changesetId).toBe((groomed as { changesetId: number }).changesetId);
    expect(lyricsChanges(draftOfLyrics(after), draftOfLyrics(after), labels)).toEqual([]);
    expect((await undoAsAdmin(admin, (groomed as { changesetId: number }).changesetId)).status).toBe("undone");
    expect((await db.work.findUniqueOrThrow({ where: { id: work.id } })).lyricsGroomed).toBe(false);
    // The agent sets it the same way.
    await apply([{ op: "update", type: "Work", id: work.id, rev: (await db.work.findUniqueOrThrow({ where: { id: work.id } })).rev, fields: { lyricsGroomed: true } }]);
    expect((await getLyricsEditData(work.id))!.lyricsGroomed).toBe(true);
  });
});
