import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getRecord } from "@/lib/data/records";
import { getPrisma } from "@/lib/db";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";
import { songWorkKind } from "../support/show-builder";

// The MCP `get_record` on a show (HSA-345): the bill, the lineup entries, the vocal entries and
// the mentions, each with the id and rev that an update or delete takes. Invented data only.

const db = getPrisma();
let agentId: string;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ agentId } = await seedAgentSource(db));
});
afterAll(async () => {
  await db.$disconnect();
});

async function apply(edits: Array<Record<string, unknown>>) {
  const preview = await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits });
  if (!preview.token) throw new Error(`no token: ${JSON.stringify(preview)}`);
  const result = await applyChanges(agentId, preview.token);
  if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
}

interface Entry {
  id: number;
  rev: number;
}
interface ShowRead {
  bill: Array<Entry & { actName: string; actBandId: number | null; role: string }>;
  lineup: Array<Entry & { person: string; instruments: Array<{ id: number; instrument: string }> }>;
  mentions: Array<Entry & { kind: string; to: string; saidBy: string | null }>;
  sets: Array<{
    id: number;
    lineup: Array<Entry & { person: string; absent: boolean }>;
    mentions: Entry[];
    segments: Array<{ id: number; workTitle: string | null; lineup: Array<Entry & { person: string }>; vocals: Array<Entry & { person: string | null; role: string; scope: string | null }>; mentions: Array<Entry & { to: string; kind: string }> }>;
  }>;
}

const readShow = async (id: number) => (await getRecord("Show", { id })) as unknown as ShowRead;

describe("get_record on a show", () => {
  it("reads a show's bill, lineup, vocals and mentions, and updates and deletes one of each through the apply", async () => {
    const showTypeId = (await db.showType.findFirstOrThrow()).id;
    const setTypeId = (await db.setType.findFirstOrThrow()).id;
    const guitar = await db.instrument.findUniqueOrThrow({ where: { name: "guitar" } });
    const [kind] = await db.referenceKind.findMany({ orderBy: { id: "asc" } });
    await apply([
      { op: "create", type: "Show", ref: "show", fields: { showTypeId, dateYear: 1981, dateMonth: 3, dateDay: 4 } },
      { op: "create", type: "Set", ref: "set", fields: { showId: { ref: "show" }, setTypeId, position: 1 } },
      { op: "create", type: "Work", ref: "work", fields: { title: "Invented Ballad", workKindId: await songWorkKind() } },
      { op: "create", type: "Passage", ref: "verse", fields: { workId: { ref: "work" }, label: "second verse" } },
      { op: "create", type: "Segment", ref: "seg", fields: { setId: { ref: "set" }, sortKey: "a0", workId: { ref: "work" } } },
      { op: "create", type: "Person", ref: "ann", fields: { name: "Ann Inventa" } },
      { op: "create", type: "Person", ref: "bo", fields: { name: "Bo Madeup" } },
      { op: "create", type: "Band", ref: "band", fields: { name: "The Pretend Players" } },
      { op: "create", type: "BillEntry", fields: { showId: { ref: "show" }, actBandId: { ref: "band" }, role: "OPENER", position: 1 } },
      { op: "create", type: "LineupEntry", ref: "guest", fields: { showId: { ref: "show" }, personId: { ref: "ann" } } },
      { op: "create", type: "LineupInstrument", fields: { lineupEntryId: { ref: "guest" }, instrumentId: guitar.id } },
      { op: "create", type: "LineupEntry", fields: { setId: { ref: "set" }, personId: { ref: "bo" }, absent: true } },
      { op: "create", type: "LineupEntry", fields: { segmentId: { ref: "seg" }, personId: { ref: "bo" } } },
      { op: "create", type: "VocalEntry", fields: { segmentId: { ref: "seg" }, personId: { ref: "ann" }, role: "LEAD" } },
      { op: "create", type: "VocalEntry", fields: { segmentId: { ref: "seg" }, personId: { ref: "bo" }, role: "HARMONY", passageId: { ref: "verse" } } },
      { op: "create", type: "Reference", fields: { fromId: { ref: "show" }, toId: { ref: "band" }, referenceKindId: kind.id, saidById: { ref: "ann" } } },
      { op: "create", type: "Reference", fields: { fromId: { ref: "seg" }, toId: { ref: "work" }, referenceKindId: kind.id } },
    ]);
    const show = await db.show.findFirstOrThrow();

    const read = await readShow(show.id);
    expect(read.bill).toEqual([expect.objectContaining({ actName: "The Pretend Players", role: "OPENER", rev: 1 })]);
    expect(read.lineup).toEqual([expect.objectContaining({ person: "Ann Inventa", instruments: [expect.objectContaining({ instrument: "guitar" })] })]);
    expect(read.mentions).toEqual([expect.objectContaining({ kind: kind.name, saidBy: "Ann Inventa", rev: 1 })]);
    const [set] = read.sets;
    expect(set.lineup).toEqual([expect.objectContaining({ person: "Bo Madeup", absent: true })]);
    // HSA-348: the set's and segment's own fields come from the same read, by column name.
    expect(set).toMatchObject({ id: expect.any(Number), rev: 1, showId: show.id, position: 1, setTypeId, bandId: null, incompleteReasonId: null });
    const [segment] = set.segments;
    const work = await db.work.findFirstOrThrow({ where: { title: "Invented Ballad" } });
    expect(segment).toMatchObject({ rev: 1, setId: set.id, sortKey: "a0", workId: work.id, extent: "COMPLETE", joinsNext: "STOPS", wordsVersionId: null });
    expect(segment.workTitle).toBe("Invented Ballad");
    expect(segment.lineup).toEqual([expect.objectContaining({ person: "Bo Madeup" })]);
    expect(segment.vocals).toEqual([
      expect.objectContaining({ person: "Ann Inventa", role: "LEAD", scope: null }),
      expect.objectContaining({ person: "Bo Madeup", role: "HARMONY", scope: "second verse" }),
    ]);
    expect(segment.mentions).toEqual([expect.objectContaining({ kind: kind.name, rev: 1 })]);
    expect(segment.mentions[0].to).toContain("Invented Ballad");

    // Update one of each, by the id and rev the read gave.
    await apply([
      { op: "update", type: "BillEntry", id: read.bill[0].id, rev: read.bill[0].rev, fields: { role: "HEADLINER" } },
      { op: "update", type: "LineupEntry", id: set.lineup[0].id, rev: set.lineup[0].rev, fields: { absent: false } },
      { op: "update", type: "VocalEntry", id: segment.vocals[0].id, rev: segment.vocals[0].rev, fields: { role: "BACKING" } },
      { op: "update", type: "Reference", id: segment.mentions[0].id, rev: segment.mentions[0].rev, fields: { certainty: "PROBABLE" } },
    ]);
    const updated = await readShow(show.id);
    expect(updated.bill[0]).toMatchObject({ role: "HEADLINER", rev: 2 });
    expect(updated.sets[0].lineup[0]).toMatchObject({ absent: false, rev: 2 });
    expect(updated.sets[0].segments[0].vocals[0]).toMatchObject({ role: "BACKING", rev: 2 });
    expect(updated.sets[0].segments[0].mentions[0]).toMatchObject({ certainty: "PROBABLE", rev: 2 });

    // Delete one of each, by the id and rev the read gave. An instrument row has no rev.
    const guest = updated.lineup[0];
    await apply([
      { op: "delete", type: "BillEntry", id: updated.bill[0].id, rev: updated.bill[0].rev },
      { op: "delete", type: "LineupInstrument", id: guest.instruments[0].id },
      { op: "delete", type: "LineupEntry", id: guest.id, rev: guest.rev },
      { op: "delete", type: "VocalEntry", id: updated.sets[0].segments[0].vocals[1].id, rev: updated.sets[0].segments[0].vocals[1].rev },
      { op: "delete", type: "Reference", id: updated.mentions[0].id, rev: updated.mentions[0].rev },
    ]);
    const after = await readShow(show.id);
    expect(after.bill).toEqual([]);
    expect(after.lineup).toEqual([]);
    expect(after.mentions).toEqual([]);
    expect(after.sets[0].segments[0].vocals.map((v) => v.person)).toEqual(["Ann Inventa"]);
  });

  it("reads a stored talk segment as stored, with its legacy ID, and agrees with get_record on the Segment (HSA-348)", async () => {
    const showTypeId = (await db.showType.findFirstOrThrow()).id;
    const setTypeId = (await db.setType.findFirstOrThrow()).id;
    await apply([
      { op: "create", type: "Show", ref: "show", fields: { showTypeId, dateYear: 1982, dateMonth: 5, dateDay: 6 } },
      { op: "create", type: "Set", ref: "set", fields: { showId: { ref: "show" }, setTypeId, position: 1 } },
      { op: "create", type: "Segment", fields: { setId: { ref: "set" }, sortKey: "a0", delivery: "SPOKEN" } },
    ]);
    // Stored by hand: the save would tidy these, an old import did not.
    const show = await db.show.findFirstOrThrow();
    const set = await db.set.update({ where: { id: (await db.set.findFirstOrThrow({ where: { showId: show.id } })).id }, data: { legacyId: "set:invented-1" } });
    const row = await db.segment.update({
      where: { id: (await db.segment.findFirstOrThrow({ where: { setId: set.id } })).id },
      data: { extent: "PARTIAL", portionNote: " the opening lines ", summary: "  A made-up joke  ", wordsAsHeard: "   ", legacyId: "segment:invented-2" },
    });
    const read = (await getRecord("Show", { id: show.id })) as unknown as { sets: Array<{ legacyId: string | null; segments: Array<Record<string, unknown>> }> };
    expect(read.sets[0].legacyId).toBe("set:invented-1");
    const [segment] = read.sets[0].segments;
    expect(segment).toMatchObject({ legacyId: "segment:invented-2", extent: "PARTIAL", portionNote: " the opening lines ", summary: "  A made-up joke  ", wordsAsHeard: "   ", delivery: "SPOKEN" });
    const own = (await getRecord("Segment", { id: row.id })) as unknown as Record<string, unknown>;
    for (const name of ["extent", "portionNote", "summary", "wordsAsHeard", "delivery", "legacyId"]) expect(segment[name]).toEqual(own[name]);
  });

  it("reads each segment's passages covered in order, its variant ticks and its renditions, and unticks by the id and rev (HSA-368)", async () => {
    const showTypeId = (await db.showType.findFirstOrThrow()).id;
    const setTypeId = (await db.setType.findFirstOrThrow()).id;
    await apply([
      { op: "create", type: "Show", ref: "show", fields: { showTypeId, dateYear: 1981, dateMonth: 3, dateDay: 14 } },
      { op: "create", type: "Set", ref: "set", fields: { showId: { ref: "show" }, setTypeId, position: 1 } },
      { op: "create", type: "Work", ref: "work", fields: { title: "Test Song", workKindId: await songWorkKind() } },
      { op: "create", type: "Version", ref: "words", fields: { workId: { ref: "work" }, name: "book words" } },
      { op: "create", type: "Passage", ref: "verse1", fields: { workId: { ref: "work" }, label: "verse 1" } },
      { op: "create", type: "Passage", ref: "chorus", fields: { workId: { ref: "work" }, label: "chorus" } },
      { op: "create", type: "Variant", ref: "long", fields: { versionId: { ref: "words" }, name: "long ending" } },
      { op: "create", type: "Segment", ref: "seg", fields: { setId: { ref: "set" }, sortKey: "a0", workId: { ref: "work" }, wordsVersionId: { ref: "words" } } },
      { op: "create", type: "PortionEntry", fields: { segmentId: { ref: "seg" }, position: 2, passageId: { ref: "chorus" } } },
      { op: "create", type: "PortionEntry", ref: "first", fields: { segmentId: { ref: "seg" }, position: 1, passageId: { ref: "verse1" } } },
      { op: "create", type: "SegmentVariant", fields: { segmentId: { ref: "seg" }, variantId: { ref: "long" } } },
      { op: "create", type: "Rendition", fields: { segmentId: { ref: "seg" }, passageId: { ref: "verse1" }, portionEntryId: { ref: "first" }, change: "CHANGED", description: "a flubbed line", wording: "line one, as sung" } },
    ]);
    const show = await db.show.findFirstOrThrow();
    const variant = await db.variant.findFirstOrThrow();

    const [segment] = (await readShow(show.id)).sets[0].segments as unknown as Array<{
      portion: Array<Entry & { position: number; passage: string }>;
      variants: Array<Entry & { variantId: number; variant: string }>;
      renditions: Array<Entry & { passage: string | null; portionEntryId: number | null; change: string | null; description: string; wording: string | null }>;
    }>;
    expect(segment.portion.map((entry) => [entry.position, entry.passage, entry.rev])).toEqual([[1, "verse 1", 1], [2, "chorus", 1]]);
    expect(segment.variants).toEqual([expect.objectContaining({ variantId: variant.id, variant: "long ending", rev: 1 })]);
    expect(segment.renditions).toEqual([
      expect.objectContaining({ passage: "verse 1", portionEntryId: segment.portion[0].id, change: "CHANGED", description: "a flubbed line", wording: "line one, as sung", rev: 1 }),
    ]);

    // Untick the variant, by the id and rev the read gave.
    await apply([{ op: "delete", type: "SegmentVariant", id: segment.variants[0].id, rev: segment.variants[0].rev }]);
    const [after] = (await readShow(show.id)).sets[0].segments as unknown as Array<{ variants: Entry[] }>;
    expect(after.variants).toEqual([]);
  });
});
