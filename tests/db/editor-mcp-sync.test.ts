import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getPrisma } from "@/lib/db";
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
