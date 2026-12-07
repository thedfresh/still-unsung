import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { applyChanges } from "@/lib/data/changes/apply";
import { previewAdminChanges } from "@/lib/data/changes/admin-save";
import { getPendingPreview } from "@/lib/data/changes/pending";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

// HSA-433: a rename rewrites the wikilinks that name the old name, in the same changeset.
const db = getPrisma();
let admin: CurrentUser;
let showId: number;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};
const evidence = { ownKnowledge: true };

async function save(edits: Array<Record<string, unknown>>): Promise<number> {
  const result = await saveAdminChanges({ edits: edits as never, evidence }, asAdmin);
  // A place rename changes an address: the save returns the review, and the curator confirms it.
  if (result.status === "preview") {
    await applyChanges(admin, result.token);
    return result.changesetId;
  }
  if (result.status !== "saved") throw new Error(`save failed: ${JSON.stringify(result)}`);
  return result.changesetId;
}

const entity = async (kind: string) => (await db.entity.create({ data: { kind: kind as "WORK" } })).id;

/** A note on the show with this body, saved the way the editor saves it, so its backlinks exist. */
async function addNote(body: string): Promise<number> {
  await save([
    { op: "create", type: "Note", ref: "n", fields: { body } },
    { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: showId } },
  ]);
  return (await db.note.findFirstOrThrow({ orderBy: { id: "desc" } })).id;
}
const bodyOf = async (id: number) => (await db.note.findUniqueOrThrow({ where: { id } })).body;

interface Kind {
  name: string;
  type: string;
  field: string;
  make: () => Promise<number>;
  /** The record whose `rev` the rename sends: the same record for all but a place name. */
  prefixes: string[];
}

const KINDS: Kind[] = [
  {
    name: "work",
    type: "Work",
    field: "title",
    prefixes: ["song"],
    make: async () => {
      const id = await entity("WORK");
      await db.work.create({ data: { id, title: "Invented Tune", workKindId: (await db.workKind.findFirstOrThrow()).id } });
      return id;
    },
  },
  {
    name: "person",
    type: "Person",
    field: "name",
    prefixes: ["person", "musician"],
    make: async () => {
      const id = await entity("PERSON");
      await db.person.create({ data: { id, name: "Invented Person", key: "invented-person" } });
      return id;
    },
  },
  {
    name: "band",
    type: "Band",
    field: "name",
    prefixes: ["band"],
    make: async () => {
      const id = await entity("BAND");
      await db.band.create({ data: { id, name: "Invented Band" } });
      return id;
    },
  },
  {
    name: "source",
    type: "Source",
    field: "title",
    prefixes: ["source", "album", "book"],
    make: async () => {
      const id = await entity("SOURCE");
      await db.source.create({ data: { id, key: "invented-source", title: "Invented Source" } });
      return id;
    },
  },
  {
    name: "place",
    type: "PlaceName",
    field: "name",
    prefixes: ["place", "venue"],
    make: async () => {
      const placeId = await entity("PLACE");
      await db.place.create({ data: { id: placeId, slug: "invented-place" } });
      const nameId = await entity("PLACE_NAME");
      await db.placeName.create({ data: { id: nameId, placeId, name: "Invented Place", position: 1 } });
      return nameId;
    },
  },
];

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  showId = await entity("SHOW");
  await db.show.create({ data: { id: showId, dateYear: 1978, dateMonth: 5, dateDay: 23, showTypeId: await showTypeId() } });
});
afterAll(async () => {
  await db.$disconnect();
});

describe("a rename rewrites the wikilinks to the old name (HSA-433)", () => {
  for (const kind of KINDS) {
    it(`a ${kind.name} rename rewrites every type name, keeps link text and headings, and one Undo restores all`, async () => {
      const id = await kind.make();
      const old = (await (db as never as Record<string, { findUniqueOrThrow: (a: object) => Promise<Record<string, unknown>> }>)[kind.type === "PlaceName" ? "placeName" : kind.type.toLowerCase()].findUniqueOrThrow({ where: { id } }))[kind.field] as string;
      const bodies = kind.prefixes.map((p) => `See [[${p}:${old}]], [[${p}: ${old.toLowerCase()}|shown]] and [[${p}:${old}#Part]].`);
      const notes: number[] = [];
      for (const body of bodies) notes.push(await addNote(body));
      const rev = (await (db as never as Record<string, { findUniqueOrThrow: (a: object) => Promise<{ rev: number }> }>)[kind.type === "PlaceName" ? "placeName" : kind.type.toLowerCase()].findUniqueOrThrow({ where: { id } })).rev;

      const changesetId = await save([{ op: "update", type: kind.type, id, rev, fields: { [kind.field]: "Renamed Thing" } }]);

      for (const [i, p] of kind.prefixes.entries()) {
        expect(await bodyOf(notes[i])).toBe(`See [[${p}:Renamed Thing]], [[${p}: Renamed Thing|shown]] and [[${p}:Renamed Thing#Part]].`);
      }
      // The backlinks follow the new name.
      const entityId = kind.type === "PlaceName" ? (await db.placeName.findUniqueOrThrow({ where: { id } })).placeId : id;
      expect(await db.backlink.count({ where: { toEntityId: entityId } })).toBe(notes.length);

      const undone = await undoAsAdmin(admin, changesetId);
      expect(undone.status).toBe("undone");
      for (const [i, body] of bodies.entries()) expect(await bodyOf(notes[i])).toBe(body);
      expect(await db.backlink.count({ where: { toEntityId: entityId } })).toBe(notes.length);
    });
  }

  it("leaves a link of the same name that resolves to another record, and a link of another type", async () => {
    const older = await entity("WORK");
    const workKindId = (await db.workKind.findFirstOrThrow()).id;
    await db.work.create({ data: { id: older, title: "Shared Name", workKindId } });
    const younger = await entity("WORK");
    await db.work.create({ data: { id: younger, title: "Shared Name", workKindId } });
    const band = await entity("BAND");
    await db.band.create({ data: { id: band, name: "Shared Name" } });
    const body = "[[song:Shared Name]] and [[band:Shared Name]].";
    const note = await addNote(body);

    // The oldest record wins the shared name: renaming the younger one leaves the link alone.
    await save([{ op: "update", type: "Work", id: younger, rev: 1, fields: { title: "Younger Renamed" } }]);
    expect(await bodyOf(note)).toBe(body);

    // Renaming the oldest rewrites its link only, not the band's.
    await save([{ op: "update", type: "Work", id: older, rev: 1, fields: { title: "Older Renamed" } }]);
    expect(await bodyOf(note)).toBe("[[song:Older Renamed]] and [[band:Shared Name]].");
  });

  it("rewrites a guide page and a page text, and says so in the review", async () => {
    const work = await entity("WORK");
    await db.work.create({ data: { id: work, title: "Invented Tune", workKindId: (await db.workKind.findFirstOrThrow()).id } });
    const band = await entity("BAND");
    await db.band.create({ data: { id: band, name: "Invented Band" } });
    await db.entity.update({ where: { id: band }, data: { pageText: "Played [[song:Invented Tune]]." } });
    const guide = await entity("GUIDE_PAGE");
    await db.guidePage.create({ data: { id: guide, title: "Guide", body: "Try [[song:invented tune]].", slug: "invented-guide" } });
    await addNote("A note with [[song:Invented Tune]].");
    await save([{ op: "update", type: "Band", id: band, rev: 1, fields: { pageText: "Played [[song:Invented Tune]]." } }]);
    await save([{ op: "update", type: "GuidePage", id: guide, rev: 1, fields: { body: "Try [[song:invented tune]]." } }]);

    // The line reaches the admin review, and the stored proposal shows the same line.
    const review = await previewAdminChanges({ edits: [{ op: "update", type: "Work", id: work, rev: 1, fields: { title: "New Tune" } }] as never, evidence }, asAdmin);
    if (review.status !== "preview") throw new Error(`review failed: ${JSON.stringify(review)}`);
    const line = '1 note and 2 pages link to the new name "New Tune": the save rewrites their wikilinks.';
    expect(review.readout.notes).toEqual([line]);
    expect((await getPendingPreview(review.changesetId))?.readout?.notes).toEqual([line]);

    await save([{ op: "update", type: "Work", id: work, rev: 1, fields: { title: "New Tune" } }]);
    expect((await db.entity.findUniqueOrThrow({ where: { id: band } })).pageText).toBe("Played [[song:New Tune]].");
    expect((await db.guidePage.findUniqueOrThrow({ where: { id: guide } })).body).toBe("Try [[song:New Tune]].");
  });

  const workKind = async () => (await db.workKind.findFirstOrThrow()).id;
  const makeWork = async (title: string) => {
    const id = await entity("WORK");
    await db.work.create({ data: { id, title, workKindId: await workKind() } });
    return id;
  };
  const rowsTo = async (id: number) => (await db.backlink.findMany({ where: { toEntityId: id }, select: { fromNoteId: true } })).map((r) => r.fromNoteId).sort();

  it("does not rewrite links to a new name that an older record holds, and says which texts keep the old name", async () => {
    const alpha = await makeWork("Alpha");
    const bravo = await makeWork("Bravo");
    const body = "See [[song:Bravo]].";
    const note = await addNote(body);
    expect(await rowsTo(bravo)).toEqual([note]);

    const edits = [{ op: "update", type: "Work", id: bravo, rev: 1, fields: { title: "Alpha" } }];
    const review = await previewAdminChanges({ edits: edits as never, evidence }, asAdmin);
    if (review.status !== "preview") throw new Error("no review");
    expect(review.readout.notes?.[0]).toContain("the note on 1978-05-23");
    expect(review.readout.notes?.[0]).toContain('keeps the old name "Bravo"');
    await save(edits);

    // The link stays as written and no longer points at any record: it does not move to the older song.
    expect(await bodyOf(note)).toBe(body);
    expect(await rowsTo(alpha)).toEqual([]);
    expect(await rowsTo(bravo)).toEqual([]);
  });

  it("rebuilds the backlinks of texts that name a shared name, when the renamed record is older", async () => {
    const older = await makeWork("Bravo");
    const younger = await makeWork("Alpha");
    const holder = await addNote("Already [[song:Alpha]].");
    const linker = await addNote("See [[song:Bravo]].");
    expect(await rowsTo(younger)).toEqual([holder]);

    const takeEdits = [{ op: "update", type: "Work", id: older, rev: 1, fields: { title: "Alpha" } }];
    const review = await previewAdminChanges({ edits: takeEdits as never, evidence }, asAdmin);
    if (review.status !== "preview") throw new Error("no review");
    // The review names the text whose link to "Alpha" now goes to the renamed record, by its show, not by an ID.
    const taken = review.readout.notes?.find((n) => n.includes("wins that name"));
    expect(taken).toContain("the note on 1978-05-23");
    expect(taken).not.toMatch(/Note \d/);
    const changesetId = await save(takeEdits);
    expect(await bodyOf(linker)).toBe("See [[song:Alpha]].");
    // The oldest record wins "Alpha" now: both texts link it, and none links the younger one.
    expect(await rowsTo(older)).toEqual([holder, linker].sort());
    expect(await rowsTo(younger)).toEqual([]);

    await undoAsAdmin(admin, changesetId);
    expect(await bodyOf(linker)).toBe("See [[song:Bravo]].");
    expect(await rowsTo(older)).toEqual([linker]);
    expect(await rowsTo(younger)).toEqual([holder]);
  });

  it("warns, and leaves the links, when the new name cannot go inside a wikilink", async () => {
    const work = await makeWork("Invented Tune");
    const body = "See [[song:Invented Tune]].";
    const note = await addNote(body);
    const edits = [{ op: "update", type: "Work", id: work, rev: 1, fields: { title: "Tune [live]" } }];
    const review = await previewAdminChanges({ edits: edits as never, evidence }, asAdmin);
    if (review.status !== "preview") throw new Error("no review");
    expect(review.readout.notes?.[0]).toContain("the note on 1978-05-23");
    expect(review.readout.notes?.[0]).toContain("cannot go inside a wikilink");
    await save(edits);
    expect(await bodyOf(note)).toBe(body);
  });

  it("merges the rewrite into an edit of a text that the same call writes", async () => {
    const work = await makeWork("Invented Tune");
    const note = await addNote("See [[song:Invented Tune]].");
    const rev = (await db.note.findUniqueOrThrow({ where: { id: note } })).rev;
    await save([
      { op: "update", type: "Work", id: work, rev: 1, fields: { title: "New Tune" } },
      { op: "update", type: "Note", id: note, rev, fields: { body: "More words: [[song:Invented Tune]] and [[song:Invented Tune|shown]]." } },
    ]);
    expect(await bodyOf(note)).toBe("More words: [[song:New Tune]] and [[song:New Tune|shown]].");
    expect(await rowsTo(work)).toEqual([note]);
  });

  it("refuses a call with two renames that swap names (a chain of two)", async () => {
    const x = await makeWork("Xray");
    const y = await makeWork("Yankee");
    const note = await addNote("[[song:Xray]] and [[song:Yankee]]");
    const result = await saveAdminChanges(
      {
        edits: [
          { op: "update", type: "Work", id: x, rev: 1, fields: { title: "Yankee" } },
          { op: "update", type: "Work", id: y, rev: 1, fields: { title: "Xray" } },
        ] as never,
        evidence,
      },
      asAdmin,
    );
    expect(result.status).toBe("blocked");
    if (result.status === "blocked") expect(result.messages[0]).toContain("Save the renames one at a time");
    expect((await db.work.findUniqueOrThrow({ where: { id: x } })).title).toBe("Xray");
    expect(await bodyOf(note)).toBe("[[song:Xray]] and [[song:Yankee]]");
  });

  it.each([
    ["the chain in order", false],
    ["the chain in reverse order", true],
  ])("refuses a chain of renames (%s)", async (_name, reverse) => {
    const a = await makeWork("Xray");
    const b = await makeWork("Yankee");
    const body = "[[song:Xray]] and [[song:Yankee]]";
    const note = await addNote(body);
    const edits = [
      { op: "update", type: "Work", id: a, rev: 1, fields: { title: "Yankee" } },
      { op: "update", type: "Work", id: b, rev: 1, fields: { title: "Zulu" } },
    ];
    const result = await saveAdminChanges({ edits: (reverse ? [...edits].reverse() : edits) as never, evidence }, asAdmin);
    expect(result.status).toBe("blocked");
    if (result.status === "blocked") expect(result.messages[0]).toContain("Save the renames one at a time");
    expect((await db.work.findUniqueOrThrow({ where: { id: a } })).title).toBe("Xray");
    expect(await bodyOf(note)).toBe(body);
  });

  it("names a page text of a record by the record, not by an ID", async () => {
    const work = await makeWork("Invented Tune");
    const band = await entity("BAND");
    await db.band.create({ data: { id: band, name: "Invented Band" } });
    await db.entity.update({ where: { id: band }, data: { pageText: "Played [[song:Invented Tune]]." } });
    await save([{ op: "update", type: "Band", id: band, rev: 1, fields: { pageText: "Played [[song:Invented Tune]]." } }]);
    const review = await previewAdminChanges({ edits: [{ op: "update", type: "Work", id: work, rev: 1, fields: { title: "Tune [live]" } }] as never, evidence }, asAdmin);
    if (review.status !== "preview") throw new Error("no review");
    expect(review.readout.notes?.[0]).toContain("the page text of Invented Band");
  });

  it("changes nothing when only the case of the name changes", async () => {
    const work = await entity("WORK");
    await db.work.create({ data: { id: work, title: "Invented Tune", workKindId: (await db.workKind.findFirstOrThrow()).id } });
    const body = "[[song:Invented Tune]]";
    const note = await addNote(body);
    await save([{ op: "update", type: "Work", id: work, rev: 1, fields: { title: "invented tune" } }]);
    expect(await bodyOf(note)).toBe(body);
  });
});
