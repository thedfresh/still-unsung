import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { agentActor } from "../support/actors";
import { applyChanges } from "@/lib/data/changes/apply";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { previewChanges } from "@/lib/data/changes/preview";
import { getShowEditData } from "@/lib/data/shows/edit";
import { indexSteps } from "@/lib/data/index-steps";
import { showHistory } from "@/lib/data/shows/edit-history";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { draftOfData, editsOf, toggleChange, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { rebaseAfterSave } from "@/lib/shows/draft-rebase";
import { patchValues, setSpeaker } from "@/lib/shows/draft-details";
import { versionLyrics, workPassages, workVersions } from "@/lib/data/picker";
import { addGuest, isAbsentAt, patchEntry, removeEntry, setAbsent, toggleAbsent } from "@/lib/shows/draft-lineup";
import { removeVocal } from "@/lib/shows/draft-vocals";
import { leadAs } from "@/lib/shows/test-objects";
import { addBill, addSegment, addSet, patchSegment, patchSet, removeBill } from "@/lib/shows/draft-ops";
import { withPanel } from "@/lib/shows/draft-panels";
import { addMention, addNote, patchMention, patchNote, removeMention, removeNote } from "@/lib/records/record-panel";
import { addCitation, citedByOfEvidence, removeCitation, type CitedBy } from "@/lib/citations/cite";
import { dryRunUndo, undoAsAdmin } from "@/lib/data/changes/undo";
import { BLANK_SEGMENT, type ShowDraft } from "@/lib/shows/edit-edits";
import { addNewPassage, addRendition, leaveOut, liveEntries, lyricsOf, moveEntry, patchRendition, removeRendition, tickVariant } from "@/lib/shows/draft-lyrics";
import { fillFromVersion } from "@/lib/shows/draft-words-switch";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

const db = getPrisma();
let admin: CurrentUser;
let showId: number;
let bandId: number;
let workId: number;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};
const own = { ownKnowledge: true };

const load = async () => (await getShowEditData(showId))!;
const setTypes = async () => (await load()).setTypes;

/** What the page does on load: the stored show is the base and the working copy. */
const open = async () => draftOfData(await load());

/**
 * Save a draft as the editor does: the ticked changes (all by default) go as the edits of one
 * shared admin save. The save must make exactly one changeset.
 */
async function save(base: DraftDoc, work: DraftDoc, only?: string[]) {
  const changes = buildChanges(base, work, await setTypes(), null, [], (await load()).instruments);
  const keys = new Set(only ?? changes.map((c) => c.key));
  const bad = changes.find((c) => c.error);
  if (bad) throw new Error(bad.error);
  const before = await db.changeset.count();
  const result = await saveAdminChanges({ edits: editsOf(changes, keys), evidence: own }, asAdmin);
  expect(result.status, JSON.stringify(result)).toBe("saved");
  expect(await db.changeset.count()).toBe(before + 1);
  return db.changeset.findFirstOrThrow({ orderBy: { id: "desc" }, include: { items: true } });
}

/** Edit the show through the draft, save it, and read the show again. */
async function change(edit: (doc: DraftDoc) => DraftDoc) {
  const base = await open();
  const set = await save(base, edit(base));
  return { set, show: await load() };
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  const show = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id: show.id, dateYear: 1978, dateMonth: 5, dateDay: 23, showTypeId: await showTypeId() } });
  showId = show.id;
  const band = await db.entity.create({ data: { kind: "BAND" } });
  await db.band.create({ data: { id: band.id, name: "The Test Band" } });
  bandId = band.id;
  const work = await db.entity.create({ data: { kind: "WORK" } });
  await db.work.create({ data: { id: work.id, title: "Test Song", workKindId: (await db.workKind.findFirstOrThrow()).id } });
  workId = work.id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("the record panel (notes and mentions)", () => {
  const note = (key: string, body: string, publicMark = false) => (d: DraftDoc) => withPanel(d, key, (p, newKey) => addNote(p, newKey("note"), body, publicMark));

  it("keeps a removed note that another record still uses, and names where else it is attached", async () => {
    await change(note("show", "A shared remark."));
    const stored = (await load()).panels.show.notes[0];
    await db.noteAttachment.create({ data: { noteId: stored.noteId!, entityId: bandId } });
    const shared = (await load()).panels.show.notes[0];
    expect(shared.elsewhere).toEqual(['band "The Test Band"']);
    await change((d) => withPanel(d, "show", (p) => removeNote(p, shared.key)));
    expect((await load()).panels.show.notes).toHaveLength(0);
    expect(await db.note.count({ where: { id: stored.noteId! } })).toBe(1);
    expect(await db.noteAttachment.count({ where: { noteId: stored.noteId!, entityId: bandId } })).toBe(1);
  });

  it("adds notes to a set and a segment, public or private, in one save with the rest", async () => {
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, workId }, "Test Song"));
    const set = (await load()).sets[0];
    const segment = set.segments[0];
    const { set: changeset, show } = await change((d) => note(`seg-${segment.id}`, "On the song.", true)(note(`set-${set.id}`, "On the set.")(d)));
    expect(changeset.items.filter((i) => i.tableName === "notes")).toHaveLength(2);
    expect(show.panels[`set-${set.id}`].notes.map((n) => [n.body, n.publicMark])).toEqual([["On the set.", false]]);
    expect(show.panels[`seg-${segment.id}`].notes.map((n) => [n.body, n.publicMark])).toEqual([["On the song.", true]]);
    // The History tab on the set (HSA-357) lists the note save, a change to what hangs from the set, above the save that made it.
    const history = (await showHistory(showId, admin.id, { who: "all", recordId: set.id, offset: 0 }))!.entries;
    expect(history.map((e) => e.changesetId)).toEqual([changeset.id, expect.any(Number)]);
    expect(history[1].changesetId).toBeLessThan(changeset.id);
  });

  it("adds, changes and removes a mention with its kind, record, who said it and how sure", async () => {
    const person = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id: person.id, name: "Sam Speaker", key: "sam-speaker" } });
    const kinds = (await load()).referenceKinds;
    expect(kinds.length).toBeGreaterThan(1);
    await change((d) =>
      withPanel(d, "show", (p, newKey) => {
        const key = newKey("ref");
        return patchMention(addMention(p, key, kinds[0].id), key, { targetKind: "work", target: { id: workId, label: "Test Song" }, saidBy: { id: person.id, label: "Sam Speaker" }, certainty: "PROBABLE" });
      }),
    );
    const stored = (await load()).panels.show.mentions[0];
    expect(stored).toMatchObject({ referenceKindId: kinds[0].id, targetKind: "work", target: { id: workId }, saidBy: { id: person.id, label: "Sam Speaker" }, certainty: "PROBABLE" });
    await change((d) => withPanel(d, "show", (p) => patchMention(p, stored.key, { referenceKindId: kinds[1].id, saidBy: null, certainty: "CONFIRMED" })));
    const changed = (await load()).panels.show.mentions[0];
    expect(changed).toMatchObject({ id: stored.id, referenceKindId: kinds[1].id, saidBy: null, certainty: "CONFIRMED" });
    await change((d) => withPanel(d, "show", (p) => removeMention(p, changed.key)));
    expect((await load()).panels.show.mentions).toHaveLength(0);
    expect(await db.reference.count()).toBe(0);
  });

  it("refuses a mention with no record before the save", async () => {
    const base = await open();
    const work = withPanel(base, "show", (p, newKey) => addMention(p, newKey("ref"), 1));
    const changes = buildChanges(base, work, await setTypes());
    expect(changes.map((c) => c.error)).toEqual(["Pick the record it mentions."]);
  });

  /** A stored note on a record, with the body as given (stored bodies are not trimmed on write). */
  const storeNote = async (entityId: number, body: string) => {
    const created = await db.note.create({ data: { body } });
    await db.noteAttachment.create({ data: { noteId: created.id, entityId } });
    return created.id;
  };

  it("opens a show with stored notes and mentions on the show, a set and a row with no change", async () => {
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, workId }, "Test Song"));
    const set = (await load()).sets[0];
    const segment = set.segments[0];
    await storeNote(showId, "On the show.");
    await storeNote(set.id, "  On the set, padded.  ");
    await storeNote(segment.id, "On the song, ends with a newline.\n");
    const kind = await db.referenceKind.findFirstOrThrow();
    for (const fromId of [showId, set.id, segment.id]) {
      const made = await db.entity.create({ data: { kind: "REFERENCE" } });
      await db.reference.create({ data: { id: made.id, fromId, toId: workId, referenceKindId: kind.id } });
    }
    const data = await load();
    const base = draftOfData(data);
    expect(buildChanges(base, base, data.setTypes, null, [], data.instruments, data.referenceKinds)).toEqual([]);
    const records = Object.entries(data.panels).filter(([key]) => !key.startsWith("ref-"));
    expect(records.map(([, p]) => [p.notes.length, p.mentions.length])).toEqual([[1, 1], [1, 1], [1, 1]]);
    // Each mention has a panel of its own record, for its citations (HSA-358).
    expect(records.flatMap(([, p]) => p.mentions).every((m) => data.panels[`ref-${m.id}`]?.entityId === m.id)).toBe(true);
  });

  it("keeps a note shared by the show and a set while one record still has it, and deletes it with the last", async () => {
    await change((d) => addSet(d, 1));
    const set = (await load()).sets[0];
    const noteId = await storeNote(showId, "Shared between two records.");
    await db.noteAttachment.create({ data: { noteId, entityId: set.id } });
    const data = await load();
    expect(data.panels.show.notes[0].elsewhere).toHaveLength(1);
    const base = draftOfData(data);
    await save(base, withPanel(base, "show", (p) => removeNote(p, p.notes[0].key)));
    expect(await db.note.count({ where: { id: noteId } })).toBe(1);
    const again = await open();
    await save(again, withPanel(again, `set-${set.id}`, (p) => removeNote(p, p.notes[0].key)));
    expect(await db.note.count({ where: { id: noteId } })).toBe(0);
  });

  it("deletes a note that both panels remove in one save, so no note stays without an attachment", async () => {
    await change((d) => addSet(d, 1));
    const set = (await load()).sets[0];
    const noteId = await storeNote(showId, "Removed from both.");
    await db.noteAttachment.create({ data: { noteId, entityId: set.id } });
    const base = await open();
    const work = withPanel(withPanel(base, "show", (p) => removeNote(p, p.notes[0].key)), `set-${set.id}`, (p) => removeNote(p, p.notes[0].key));
    await save(base, work);
    expect(await db.note.count({ where: { id: noteId } })).toBe(0);
    expect(await db.noteAttachment.count({ where: { noteId } })).toBe(0);
  });

  /** A note shared by the show and one new set. */
  const sharedNote = async (body: string) => {
    await change((d) => addSet(d, 1));
    const set = (await load()).sets[0];
    const noteId = await storeNote(showId, body);
    await db.noteAttachment.create({ data: { noteId, entityId: set.id } });
    return { set, noteId };
  };

  it("keeps the new text of a shared note after a save of only that change, then a save of all", async () => {
    const { noteId } = await sharedNote("Billed as the band.");
    const base = await open();
    const work = withPanel({ ...base, show: { ...base.show, fields: { ...base.show.fields, billedAs: "Flyer name" } } }, "show", (p) => patchNote(p, p.notes[0].key, { body: "Billed as the quartet." }));
    const data = await load();
    const changes = buildChanges(base, work, data.setTypes, null, [], data.instruments, data.referenceKinds);
    const noteChange = changes.find((c) => c.edits.some((e) => e.type === "Note"))!;
    expect(changes.filter((c) => c.edits.some((e) => e.type === "Note"))).toHaveLength(1);
    await save(base, work, [noteChange.key]);
    const next = rebaseAfterSave(base, work, changes, new Set([noteChange.key]), await load())!;
    const rest = buildChanges(next.base, next.work, data.setTypes, null, [], data.instruments, data.referenceKinds);
    expect(rest.flatMap((c) => c.edits).some((e) => e.type === "Note")).toBe(false);
    await save(next.base, next.work);
    expect((await db.note.findUniqueOrThrow({ where: { id: noteId } })).body).toBe("Billed as the quartet.");
  });

  it("saves the two removals of a shared note together, so no note is left without an attachment", async () => {
    const { set, noteId } = await sharedNote("Removed from both.");
    const base = await open();
    const work = withPanel(withPanel(base, "show", (p) => removeNote(p, p.notes[0].key)), `set-${set.id}`, (p) => removeNote(p, p.notes[0].key));
    const data = await load();
    const changes = buildChanges(base, work, data.setTypes, null, [], data.instruments, data.referenceKinds);
    const ticked = toggleChange(changes, new Set(), changes[0].key, true);
    expect([...ticked].sort()).toEqual(changes.map((c) => c.key).sort());
    await save(base, work, [...ticked]);
    expect(await db.note.count({ where: { id: noteId } })).toBe(0);
  });

  it("deletes a set and removes its shared note from the show in one save, with no orphan note", async () => {
    const { set, noteId } = await sharedNote("On the show and the set.");
    const base = await open();
    const work = withPanel(patchSet(base, `set-${set.id}`, { removed: true }), "show", (p) => removeNote(p, p.notes[0].key));
    await save(base, work);
    expect(await db.set.count({ where: { id: set.id } })).toBe(0);
    expect(await db.note.count({ where: { id: noteId } })).toBe(0);
    expect(await db.noteAttachment.count()).toBe(0);
  });

  it("lists the outside links, and the show's changes in the History tab, which the one undo function can undo", async () => {
    const system = await db.linkSystem.findFirstOrThrow();
    await db.externalId.create({ data: { entityId: showId, linkSystemId: system.id, value: "ext-123" } });
    const { set: changeset } = await change((d) => ({ ...d, show: { ...d.show, fields: { ...d.show.fields, billedAs: "Flyer name" } } }));
    const panel = (await load()).panels.show;
    expect(panel.facts.links).toEqual([{ system: system.name, value: "ext-123" }]);
    expect((await showHistory(showId, admin.id, { who: "you", recordId: showId, offset: 0 }))!.entries[0]).toMatchObject({ changesetId: changeset.id, author: "you", applied: true });
    expect((await dryRunUndo(admin, changeset.id)).messages).toEqual([]);
    // A later change to the same record: the earlier one is refused, in words that name the later change.
    const { set: later } = await change((d) => ({ ...d, show: { ...d.show, fields: { ...d.show.fields, billedAs: "Another name" } } }));
    const refused = (await dryRunUndo(admin, changeset.id)).messages;
    expect(refused.join(" ")).toContain(String(later.id));
  });
});

describe("citing one fact (HSA-230)", () => {
  const addSource = async (title: string) => {
    const made = await db.entity.create({ data: { kind: "SOURCE" } });
    await db.source.create({ data: { id: made.id, key: title.toLowerCase().replaceAll(" ", "-"), title } });
    return made.id;
  };
  const cite = (key: string, aspect: string, by: CitedBy, place = "", note = "") => (d: DraftDoc) =>
    withPanel(d, key, (p, newKey) => ({ ...p, citations: addCitation(p.citations, newKey("cite"), aspect, { by, place, citedOn: "", excerpt: "", note }) }));

  it("saves citations of a show fact, a set fact and a row fact in one save, reads them back, and removes one", async () => {
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, workId }, "Test Song"));
    const set = (await load()).sets[0];
    const segment = set.segments[0];
    const sourceId = await addSource("Test Flyer");
    const flyer: CitedBy = { sourceId, recordingId: null, contributorId: null, label: 'source "Test Flyer"' };
    const { set: changeset, show } = await change((d) =>
      cite(`seg-${segment.id}`, "SEGMENT_VOCALS", flyer)(cite(`set-${set.id}`, "SET_TYPE", flyer)(cite("show", "SHOW_DATE", flyer, "p. 4", "faint print")(d))),
    );
    expect(changeset.items.filter((i) => i.tableName === "citations")).toHaveLength(3);
    expect(show.panels.show.citations).toEqual([
      expect.objectContaining({ aspect: "SHOW_DATE", sourceId, label: 'source "Test Flyer"', place: "p. 4", note: "faint print", removed: false }),
    ]);
    expect(show.panels[`set-${set.id}`].citations.map((c) => c.aspect)).toEqual(["SET_TYPE"]);
    expect(show.panels[`seg-${segment.id}`].citations.map((c) => c.aspect)).toEqual(["SEGMENT_VOCALS"]);
    // A fresh draft of the stored show has no change.
    const base = draftOfData(show);
    expect(buildChanges(base, base, show.setTypes, null, [], show.instruments, show.referenceKinds)).toEqual([]);
    const stored = show.panels.show.citations[0];
    await change((d) => withPanel(d, "show", (p) => ({ ...p, citations: removeCitation(p.citations, stored.key) })));
    expect(await db.citation.count({ where: { entityId: showId } })).toBe(0);
    expect(await db.citation.count()).toBe(2);
  });

  it("takes the draft's evidence as the support of a citation: a recent source with its place", async () => {
    const sourceId = await addSource("Test Tape List");
    const picked = citedByOfEvidence({ kind: "recent", evidence: { sourceId, place: "track 3" } }, null);
    if ("error" in picked) throw new Error(picked.error);
    const { show } = await change(cite("show", "SHOW_HUNTER_PERFORMED", picked.by, picked.place));
    expect(show.panels.show.citations[0]).toMatchObject({ aspect: "SHOW_HUNTER_PERFORMED", sourceId, place: "track 3" });
  });

  it("cites a bill row and a lineup entry of the show, a set and a row on their own record, reads them back, and deletes a cited row with its citations (HSA-346)", async () => {
    const guest = async (name: string) => {
      const made = await db.entity.create({ data: { kind: "PERSON" } });
      await db.person.create({ data: { id: made.id, name, key: name.toLowerCase().replaceAll(" ", "-") } });
      return { id: made.id, label: name };
    };
    const [ann, ben, cy] = [await guest("Ann Guest"), await guest("Ben Guest"), await guest("Cy Guest")];
    await change((d) => addBill(addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, workId }, "Test Song"), { kind: "band", id: bandId }, "The Test Band", "OPENER", "CONFIRMED"));
    const made = await load();
    const [setKey, segKey] = [`set-${made.sets[0].id}`, `seg-${made.sets[0].segments[0].id}`];
    await change((d) => addGuest(addGuest(addGuest(d, "show", ann, []), setKey, ben, []), segKey, cy, []));
    const data = await load();
    const billId = data.bill[0].id;
    const [showEntry, setEntry, segEntry] = [data.lineup[0].id, data.sets[0].lineup[0].id, data.sets[0].segments[0].lineup[0].id];
    // A citation stored by the import or the MCP tools: the editor reads it on the bill row.
    const sourceId = await addSource("Test Poster");
    await db.citation.create({ data: { entityId: billId, aspect: "SHOW_BILLING", sourceId } });
    expect((await load()).panels[`bill-${billId}`].citations).toEqual([expect.objectContaining({ aspect: "SHOW_BILLING", sourceId, removed: false })]);

    const poster: CitedBy = { sourceId, recordingId: null, contributorId: null, label: 'source "Test Poster"' };
    const { set: changeset } = await change((d) =>
      cite(`lu-${segEntry}`, "SHOW_LINEUP", poster)(cite(`lu-${setEntry}`, "SHOW_LINEUP", poster)(cite(`lu-${showEntry}`, "SHOW_LINEUP", poster)(cite(`set-${data.sets[0].id}`, "SHOW_LINEUP", poster)(d)))),
    );
    expect(changeset.items.filter((i) => i.tableName === "citations")).toHaveLength(4);
    const stored = await db.citation.findMany({ where: { sourceId }, orderBy: { id: "asc" }, select: { entityId: true, aspect: true } });
    expect(stored).toEqual([
      { entityId: billId, aspect: "SHOW_BILLING" },
      { entityId: data.sets[0].id, aspect: "SHOW_LINEUP" },
      { entityId: showEntry, aspect: "SHOW_LINEUP" },
      { entityId: setEntry, aspect: "SHOW_LINEUP" },
      { entityId: segEntry, aspect: "SHOW_LINEUP" },
    ]);
    const back = await load();
    for (const id of [showEntry, setEntry, segEntry]) expect(back.panels[`lu-${id}`].citations.map((c) => c.aspect)).toEqual(["SHOW_LINEUP"]);

    // Deleting a cited bill row and a cited lineup entry deletes their citations in the same save.
    await change((d) => removeEntry(removeBill(d, `bill-${billId}`), "show", `lu-${showEntry}`));
    expect(await db.billEntry.count({ where: { id: billId } })).toBe(0);
    expect(await db.lineupEntry.count({ where: { id: showEntry } })).toBe(0);
    expect(await db.citation.count({ where: { entityId: { in: [billId, showEntry] } } })).toBe(0);
    expect(await db.citation.count({ where: { sourceId } })).toBe(3);

    // HSA-348: deleting a row takes its cited lineup entry and the citation; Undo brings both back.
    const { set: rowDelete } = await change((d) => patchSegment(d, setKey, segKey, { removed: true }));
    expect(await db.lineupEntry.count({ where: { id: segEntry } })).toBe(0);
    expect(await db.citation.count({ where: { entityId: segEntry } })).toBe(0);
    expect((await undoAsAdmin(admin, rowDelete.id)).status).toBe("undone");
    expect(await db.citation.findMany({ where: { entityId: segEntry }, select: { aspect: true, sourceId: true } })).toEqual([{ aspect: "SHOW_LINEUP", sourceId }]);

    // Deleting the set takes its own lineup citation, its cited entry and the row's, with their citations.
    await change((d) => patchSet(d, setKey, { removed: true }));
    expect(await db.lineupEntry.count({ where: { id: { in: [setEntry, segEntry] } } })).toBe(0);
    expect(await db.citation.count({ where: { sourceId } })).toBe(0);
  });
});

describe("the lineup of the show and of a set", () => {
  const person = async (name: string, key: string) => {
    const entity = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id: entity.id, name, key } });
    return entity.id;
  };
  const entryOf = async (data: { bandId?: number; personId: number; dateYear?: number }) => {
    const entity = await db.entity.create({ data: { kind: "LINEUP_ENTRY" } });
    return db.lineupEntry.create({ data: { id: entity.id, ...data } });
  };

  it("reads the band's members on the show's date, with their instruments or defaults, and not those off the dates", async () => {
    const guitar = await db.instrument.findFirstOrThrow({ orderBy: { id: "asc" } });
    const bass = await db.instrument.findFirstOrThrow({ orderBy: { id: "desc" } });
    const [ann, ben, cy] = [await person("Ann Member", "ann-member"), await person("Ben Member", "ben-member"), await person("Cy Gone", "cy-gone")];
    await db.personInstrument.create({ data: { personId: ben, instrumentId: bass.id } });
    const annEntry = await entryOf({ bandId, personId: ann, dateYear: 1970 });
    await db.lineupInstrument.create({ data: { lineupEntryId: annEntry.id, instrumentId: guitar.id } });
    await entryOf({ bandId, personId: ben, dateYear: 1975 });
    await entryOf({ bandId, personId: cy, dateYear: 1960 }).then((e) => db.lineupEntry.update({ where: { id: e.id }, data: { dateEndYear: 1965 } }));
    await db.show.update({ where: { id: showId }, data: { bandId } });
    const data = await load();
    const members = data.lineupBands.find((b) => b.id === bandId)!.members;
    expect(members.map((m) => [m.name, m.instruments])).toEqual([["Ann Member", [guitar.displayName]], ["Ben Member", [bass.displayName]]]);
    expect(data.lineup).toEqual([]);
  });

  it("saves an absence and a guest with instruments in one changeset, and reads them back", async () => {
    const guitar = await db.instrument.findFirstOrThrow({ orderBy: { id: "asc" } });
    const [ann, guest] = [await person("Ann Member", "ann-member"), await person("Gus Guest", "gus-guest")];
    await entryOf({ bandId, personId: ann, dateYear: 1970 });
    await db.show.update({ where: { id: showId }, data: { bandId } });
    const base = await open();
    const work = addGuest(toggleAbsent(base, "show", { id: ann, label: "Ann Member" }), "show", { id: guest, label: "Gus Guest" }, [guitar.id]);
    const instruments = (await load()).instruments;
    const changes = buildChanges(base, patchEntry(work, "show", "lu-new2", { sings: true, certainty: "PROBABLE" }), await setTypes(), null, [], instruments);
    expect(changes.map((c) => c.kind)).toEqual(["new", "new"]);
    const before = await db.changeset.count();
    const result = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((c) => c.key))), evidence: own }, asAdmin);
    expect(result.status, JSON.stringify(result)).toBe("saved");
    expect(await db.changeset.count()).toBe(before + 1);
    const stored = (await load()).lineup;
    expect(stored.map((e) => [e.personName, e.absent, e.sings, e.certainty, e.instruments.map((i) => i.instrumentId)])).toEqual([
      ["Ann Member", true, false, "CONFIRMED", []],
      ["Gus Guest", false, true, "PROBABLE", [guitar.id]],
    ]);
    // A second click takes the absence back; removing the guest deletes the entry and its instruments.
    const again = await open();
    const back = removeEntry(toggleAbsent(again, "show", { id: ann, label: "Ann Member" }), "show", `lu-${again.lineup[1].id}`);
    await save(again, back);
    expect((await load()).lineup).toEqual([]);
    expect(await db.lineupInstrument.count()).toBe(0);
  });

  it("saves a guest of a set, and a guest of a set added in the same save", async () => {
    const guest = await person("Gus Guest", "gus-guest");
    const base = await open();
    const withSet = addSet(base, (await load()).setTypes[0].id);
    const newSet = withSet.sets[0].key;
    const work = addGuest(withSet, newSet, { id: guest, label: "Gus Guest" }, []);
    await save(base, work);
    const stored = await load();
    expect(stored.sets).toHaveLength(1);
    expect(stored.sets[0].lineup.map((e) => e.personName)).toEqual(["Gus Guest"]);
    expect(stored.lineup).toEqual([]);
    // A delete of the set takes its lineup entries with it.
    const again = await open();
    await save(again, { ...again, sets: again.sets.map((s) => ({ ...s, removed: true })) });
    expect(await db.lineupEntry.count({ where: { personId: guest } })).toBe(0);
  });
});

describe("who played and sang on one song", () => {
  const person = async (name: string, key: string) => {
    const entity = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id: entity.id, name, key } });
    return entity.id;
  };

  it("saves a 'not on this song', a guest and a lead vocal in one changeset, and leaves an unchanged passage-level vocal entry alone", async () => {
    const [ann, gus, sue, pat] = [await person("Ann Member", "ann-member"), await person("Gus Guest", "gus-guest"), await person("Sue Singer", "sue-singer"), await person("Pat Harmony", "pat-harmony")];
    const entry = await db.entity.create({ data: { kind: "LINEUP_ENTRY" } });
    await db.lineupEntry.create({ data: { id: entry.id, bandId, personId: ann, dateYear: 1970 } });
    await db.show.update({ where: { id: showId }, data: { bandId } });
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary: "the song", workId }, "Test Song"));
    const segment = (await load()).sets[0].segments[0];
    // A vocal entry for one passage: the draft holds it too, and is not the song's lead (HSA-353).
    const passageEntity = await db.entity.create({ data: { kind: "PASSAGE" } });
    const passage = await db.passage.create({ data: { id: passageEntity.id, workId, label: "verse 2" } });
    const vocalEntity = await db.entity.create({ data: { kind: "VOCAL_ENTRY" } });
    await db.vocalEntry.create({ data: { id: vocalEntity.id, segmentId: segment.id, personId: pat, role: "HARMONY", passageId: passage.id } });
    const base = await open();
    expect(base.sets[0].segments[0].vocals?.map((v) => [v.personLabel, v.passage?.label])).toEqual([["Pat Harmony", "verse 2"]]);
    const key = `seg-${segment.id}`;
    const work = leadAs(addGuest(toggleAbsent(base, key, { id: ann, label: "Ann Member" }), key, { id: gus, label: "Gus Guest" }, []), key, { id: sue, label: "Sue Singer" });
    const changes = buildChanges(base, work, await setTypes(), null, [], (await load()).instruments);
    expect(changes.map((c) => c.kind)).toEqual(["new", "new", "new"]);
    await save(base, work);
    const stored = (await load()).sets[0].segments[0];
    expect(stored.lineup.map((e) => [e.personName, e.absent])).toEqual([["Ann Member", true], ["Gus Guest", false]]);
    expect(stored.vocals.map((v) => [v.personName, v.role])).toEqual([["Pat Harmony", "HARMONY"], ["Sue Singer", "LEAD"]]);
    expect(await db.lineupEntry.count({ where: { segmentId: segment.id } })).toBe(2);
    // The passage-level entry is still there, unchanged.
    expect(await db.vocalEntry.findMany({ where: { passageId: passage.id }, select: { personId: true, role: true } })).toEqual([{ personId: pat, role: "HARMONY" }]);
    // A second save swaps the lead for another person (the old entry goes, a new one comes), takes the absence back and removes the guest and the lead.
    const again = await open();
    const lead = again.sets[0].segments[0].vocals!.find((v) => v.role === "LEAD")!;
    const gone = removeVocal(again, key, lead.key);
    expect(buildChanges(again, leadAs(again, key, { id: gus, label: "Gus Guest" }), await setTypes(), null, [], []).map((c) => c.kind).sort()).toEqual(["new", "removed"]);
    const guestKey = again.sets[0].segments[0].lineup![1].key;
    const absentKey = again.sets[0].segments[0].lineup![0].key;
    await save(again, removeEntry(removeEntry(gone, key, guestKey), key, absentKey));
    const empty = (await load()).sets[0].segments[0];
    expect(empty.lineup).toEqual([]);
    expect(empty.vocals.map((v) => [v.personName, v.passage?.label])).toEqual([["Pat Harmony", "verse 2"]]);
    expect(await db.vocalEntry.count({ where: { passageId: passage.id } })).toBe(1);
    // A delete of the song takes its entries with it.
    const third = await open();
    const withGuest = addGuest(third, key, { id: gus, label: "Gus Guest" }, []);
    await save(third, withGuest);
    const fourth = await open();
    await save(fourth, { ...fourth, sets: fourth.sets.map((s) => ({ ...s, segments: s.segments.map((seg) => ({ ...seg, removed: true })) })) });
    expect(await db.lineupEntry.count({ where: { segmentId: segment.id } })).toBe(0);
  });

  it("saves the entries of a song made in the same save", async () => {
    const [gus, sue] = [await person("Gus Guest", "gus-guest"), await person("Sue Singer", "sue-singer")];
    const base = await open();
    const withRow = addSegment(addSet(base, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary: "new song", workId }, "Test Song");
    const key = withRow.sets[0].segments[0].key;
    const work = leadAs(addGuest(withRow, key, { id: gus, label: "Gus Guest" }, []), key, { id: sue, label: "Sue Singer" });
    const changes = buildChanges(base, work, await setTypes(), null, [], []);
    expect(changes.filter((c) => c.key.startsWith("lu-") || c.key.startsWith("vo-")).every((c) => c.needs.includes(key))).toBe(true);
    await save(base, work);
    const stored = (await load()).sets[0].segments[0];
    expect(stored.lineup.map((e) => e.personName)).toEqual(["Gus Guest"]);
    expect(stored.vocals.map((v) => v.personName)).toEqual(["Sue Singer"]);
  });
});

describe("the show's own facts (S8)", () => {
  const facts = (doc: DraftDoc, patch: Partial<ShowDraft>, showTypeLabel?: string): DraftDoc => ({
    ...doc,
    show: { ...doc.show, ...(showTypeLabel ? { showTypeLabel } : {}), fields: { ...doc.show.fields, ...patch } },
  });

  it("saves the date range, its doubt, the time, the order, the show type and the public mark, and reads each back", async () => {
    const other = await db.showType.create({ data: { name: "Invented private party", position: 99 } });
    const { show } = await change((d) =>
      facts(
        d,
        { date: "1978-05-23 to 25", dateCertainty: "POSSIBLE", timeLabel: "Late", scheduledTime: "22:30", scheduledTimeCertainty: "PROBABLE", orderOnDate: "2", showTypeId: other.id, publicMark: false },
        other.name,
      ),
    );
    expect([show.year, show.month, show.day]).toEqual([1978, 5, 23]);
    expect(show.facts).toEqual({
      endYear: 1978,
      endMonth: 5,
      endDay: 25,
      dateCertainty: "POSSIBLE",
      timeLabel: "Late",
      scheduledTime: "22:30",
      scheduledTimeCertainty: "PROBABLE",
      orderOnDate: 2,
      showTypeId: other.id,
      publicMark: false,
      pageText: "",
      hunterCertainty: "CONFIRMED",
      placeCertainty: "CONFIRMED",
      statusCertainty: "CONFIRMED",
      eventName: null,
      eventKindId: null,
    });
    expect((await db.entity.findUniqueOrThrow({ where: { id: showId } })).isPublic).toBe(false);
    // The stored show opens as the same text: no change. Emptied boxes store nothing.
    const again = draftOfData(show);
    expect(again.show.fields.date).toBe("1978-05-23 to 1978-05-25");
    expect(buildChanges(again, again, show.setTypes)).toEqual([]);
    // A change of the date or label changes the address, so it goes through the review; this one does not.
    const { show: cleared } = await change((d) => facts(d, { scheduledTime: "", orderOnDate: "", dateCertainty: "CONFIRMED", publicMark: true }));
    // The label is still "Late", so the save puts its default time back (`withDefaultTime`).
    expect([cleared.facts.scheduledTime, cleared.facts.orderOnDate, cleared.facts.dateCertainty, cleared.facts.publicMark]).toEqual(["22:00", null, "CONFIRMED", true]);
  });

  it("writes 'Hunter did not perform' as his absent show-level lineup entry, with how sure, and 'yes' removes it", async () => {
    const entity = await db.entity.create({ data: { kind: "PERSON" } });
    const hunter = await db.person.create({ data: { id: entity.id, name: "Robert Hunter", key: "robert-hunter" } });
    const data = await load();
    expect(data.hunter).toEqual({ id: hunter.id, label: "Robert Hunter" });
    const { show } = await change((d) => setAbsent(facts(d, { hunterCertainty: "PROBABLE" }), "show", data.hunter!, true));
    expect(show.facts.hunterCertainty).toBe("PROBABLE");
    expect(show.lineup.map((e) => [e.personId, e.absent])).toEqual([[hunter.id, true]]);
    // The lineup section reads the same entry.
    expect(isAbsentAt(draftOfData(show), "show", hunter.id)).toBe(true);
    const { show: back } = await change((d) => setAbsent(d, "show", data.hunter!, false));
    expect(back.lineup).toEqual([]);
    expect(await db.lineupEntry.count({ where: { personId: hunter.id } })).toBe(0);
  });

  it("refuses two shows on one date with no time and no distinct orders, in plain words, and saves once they are ordered", async () => {
    const twin = await db.entity.create({ data: { kind: "SHOW" } });
    await db.show.create({ data: { id: twin.id, dateYear: 1978, dateMonth: 5, dateDay: 24, orderOnDate: 1, showTypeId: await showTypeId() } });
    const base = await open();
    const sameDay = facts(base, { date: "1978-05-24" });
    const edits = editsOf(buildChanges(base, sameDay, await setTypes()), new Set(["show"]));
    await expect(saveAdminChanges({ edits, evidence: own }, asAdmin)).rejects.toMatchObject({ message: expect.stringContaining("give each one a different order on the date") });
    const { show } = await change((d) => facts(d, { date: "1978-05-24", orderOnDate: "2" }));
    expect([show.day, show.facts.orderOnDate]).toEqual([24, 2]);
  });
});

describe("the MCP server and the editor", () => {
  const typeId = async () => (await db.setType.findFirstOrThrow()).id;

  it("takes the edits a draft builds in its preview, unchanged", async () => {
    const base = await open();
    let work = { ...base, show: { ...base.show, fields: { ...base.show.fields, billedAs: "Flyer" } } };
    work = addBill(work, { kind: "band", id: bandId }, "The Test Band", "OPENER", "POSSIBLE");
    work = addSegment(addSet(work, await typeId()), "set-new2", { kind: "end" }, { ...BLANK_SEGMENT, summary: "talk", workId }, null);
    work = addSegment(work, "set-new2", { kind: "end" }, { ...BLANK_SEGMENT, summary: "part" }, null);
    work = withPanel(work, "show", (p, newKey) => addNote(p, newKey("note"), "Remark.", true));
    const changes = buildChanges(base, work, await setTypes());
    const edits = editsOf(changes, new Set(changes.map((c) => c.key)));
    const preview = await previewChanges(agentActor(admin.id), { evidence: own, edits });
    expect(preview.warnings).toEqual([]);
    expect(preview.conflicts).toEqual([]);
    expect(preview.token).toBeTruthy();
    expect(await db.changeset.count({ where: { status: "APPLIED" } })).toBe(0);
    const applied = await applyChanges(agentActor(admin.id), preview.token as string);
    expect(applied.ok).toBe(true);
    expect((await load()).sets[0].segments.map((s) => s.number)).toEqual(["1", "2"]);
  });

  it("lets the editor change a show that an MCP edit changed, and sees an MCP edit made after the draft began as a conflict", async () => {
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary: "from the start" }, null));
    const segment = (await load()).sets[0].segments[0];
    const mcp = async (summary: string, rev: number) => {
      const preview = await previewChanges(agentActor(admin.id), { evidence: own, edits: [{ op: "update", type: "Segment", id: segment.id, rev, fields: { summary } }] });
      expect(preview.token).toBeTruthy();
      expect((await applyChanges(agentActor(admin.id), preview.token as string)).ok).toBe(true);
    };
    // The draft starts before the MCP edit.
    const staleBase = await open();
    await mcp("by an agent", segment.rev);
    // A draft that starts after it works from the new version.
    const { show } = await change((d) => patchSegment(d, d.sets[0].key, `seg-${segment.id}`, { values: { ...d.sets[0].segments[0].values, summary: "by the editor" } }));
    expect(show.sets[0].segments[0].summary).toBe("by the editor");
    // The draft that began earlier shows the conflict, and nothing is written.
    const stale = patchSegment(staleBase, staleBase.sets[0].key, `seg-${segment.id}`, { values: { ...staleBase.sets[0].segments[0].values, summary: "too late" } });
    const edits = editsOf(buildChanges(staleBase, stale, show.setTypes), new Set([`seg-${segment.id}`]));
    const result = await saveAdminChanges({ edits, evidence: own }, asAdmin);
    expect(result.status).toBe("conflict");
    expect((await load()).sets[0].segments[0].summary).toBe("by the editor");
  });
});

describe("the opened row (HSA-229)", () => {
  const person = async (name: string, key: string) => {
    const entity = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id: entity.id, name, key } });
    return entity.id;
  };
  const version = async (work: number, name: string, versionOf: "WORDS" | "TUNE", displayName: string | null = null) => {
    const entity = await db.entity.create({ data: { kind: "VERSION" } });
    await db.version.create({ data: { id: entity.id, workId: work, name, versionOf, displayName } });
    return entity.id;
  };

  it("sets every segment field in one change, reads them back, and a fresh draft of the stored show has no change", async () => {
    const ballad = await db.entity.create({ data: { kind: "WORK" } });
    await db.work.create({ data: { id: ballad.id, title: "Old Ballad", workKindId: (await db.workKind.findFirstOrThrow()).id } });
    const wordsVersion = await version(ballad.id, "1880 broadside", "WORDS");
    const tuneVersion = await version(workId, "the slow tune", "TUNE", "Slow tune");
    const [speaker, scribe] = [await person("Pat Speaker", "pat-speaker"), await person("Tess Scribe", "tess-scribe")];
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, workId }, "Test Song"));
    const base = await open();
    const key = base.sets[0].segments[0].key;
    const work = patchValues(base, base.sets[0].key, key, {
      delivery: "SPOKEN",
      workCertainty: "PROBABLE",
      wordsFrom: { id: ballad.id, label: "Old Ballad" },
      wordsFromCertainty: "POSSIBLE",
      tuneFrom: { id: workId, label: "Test Song" },
      wordsVersion: { id: wordsVersion, label: "1880 broadside" },
      tuneVersion: { id: tuneVersion, label: "Slow tune" },
      deliveredBy: { id: speaker, label: "Pat Speaker" },
      deliveredByCertainty: "PROBABLE",
      playedCertainty: "PROBABLE",
      extent: "FRAGMENT",
      cutAtStart: true,
      cutAtEnd: true,
      hasGaps: true,
      portionNote: "the last verse",
      joinsNext: true,
      summary: "Recites the old ballad.",
      wordsAsHeard: "  and the words, as heard\n",
      transcribedBy: { id: scribe, label: "Tess Scribe" },
      wordsPublic: true,
    });
    const changes = buildChanges(base, work, await setTypes(), null, [], (await load()).instruments);
    expect(changes).toHaveLength(1);
    await save(base, work);
    const row = await db.segment.findFirstOrThrow({ where: { set: { showId } } });
    expect(row).toMatchObject({
      delivery: "SPOKEN",
      workId,
      workCertainty: "PROBABLE",
      wordsFromWorkId: ballad.id,
      wordsFromCertainty: "POSSIBLE",
      tuneFromWorkId: workId,
      tuneFromCertainty: "CONFIRMED",
      wordsVersionId: wordsVersion,
      tuneVersionId: tuneVersion,
      deliveredById: speaker,
      deliveredByCertainty: "PROBABLE",
      playedCertainty: "PROBABLE",
      // A spoken segment with a work recites it, and keeps its extent.
      extent: "FRAGMENT",
      cutAtStart: true,
      cutAtEnd: true,
      hasGaps: true,
      portionNote: "the last verse",
      joinsNext: "RUNS_INTO",
      summary: "Recites the old ballad.",
      wordsAsHeard: "  and the words, as heard\n",
      transcribedById: scribe,
      wordsPublic: true,
    });
    const details = (await load()).sets[0].segments[0].details;
    expect(details.wordsVersion).toEqual({ id: wordsVersion, label: "1880 broadside" });
    expect(details.tuneVersion).toEqual({ id: tuneVersion, label: "Slow tune" });
    expect(details.deliveredBy).toEqual({ id: speaker, label: "Pat Speaker" });
    const fresh = await open();
    expect(buildChanges(fresh, fresh, await setTypes(), null, [], (await load()).instruments)).toEqual([]);
  });

  it("stores the speaker as picked, Robert Hunter included, and clearing the pick stores no person", async () => {
    const hunter = await person("Robert Hunter", "robert-hunter");
    const other = await person("Pat Speaker", "pat-speaker");
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, delivery: "SPOKEN", deliveredBy: { id: other, label: "Pat Speaker" } }, null));
    expect((await db.segment.findFirstOrThrow()).deliveredById).toBe(other);
    const base = await open();
    const [setKey, key] = [base.sets[0].key, base.sets[0].segments[0].key];
    await save(base, setSpeaker(base, setKey, key, { id: hunter, label: "Robert Hunter" }));
    expect((await db.segment.findFirstOrThrow()).deliveredById).toBe(hunter);
    const named = await open();
    expect(buildChanges(named, named, await setTypes(), null, [], (await load()).instruments)).toEqual([]);
    await save(named, setSpeaker(named, setKey, key, null));
    expect((await db.segment.findFirstOrThrow()).deliveredById).toBeNull();
  });

  it("stores new talk not flagged for Stage talk, and the check box flags it and clears it (item 216)", async () => {
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, delivery: "SPOKEN", summary: "Hunter tunes up." }, null));
    expect((await db.segment.findFirstOrThrow()).onShowPage).toBe(false);
    const base = await open();
    const [setKey, key] = [base.sets[0].key, base.sets[0].segments[0].key];
    expect(base.sets[0].segments[0].values.onShowPage).toBe(false);
    const flagged = patchValues(base, setKey, key, { onShowPage: true });
    expect(buildChanges(base, flagged, await setTypes(), null, [], (await load()).instruments)).toHaveLength(1);
    await save(base, flagged);
    expect((await db.segment.findFirstOrThrow()).onShowPage).toBe(true);
    const saved = await open();
    expect(saved.sets[0].segments[0].values.onShowPage).toBe(true);
    expect(buildChanges(saved, saved, await setTypes(), null, [], (await load()).instruments)).toEqual([]);
    await save(saved, patchValues(saved, setKey, key, { onShowPage: false }));
    expect((await db.segment.findFirstOrThrow()).onShowPage).toBe(false);
  });

  it("reads the versions of the row's works, words and tune, in the name sort", async () => {
    await version(workId, "The second", "WORDS");
    await version(workId, "A first", "TUNE");
    await version(workId, "middle", "WORDS", "Middle (shown)");
    const versions = await workVersions([workId]);
    expect(versions.map((v) => [v.label, v.versionOf])).toEqual([["A first", "TUNE"], ["Middle (shown)", "WORDS"], ["The second", "WORDS"]]);
    expect(await workVersions([])).toEqual([]);
  });
});

describe("the editor's header: previous and next show, and the reference (S15, S18)", () => {
  /** One more show on a day of May 1978: private ones too, as the admin sees every show. */
  const addShowOn = async (day: number, extra: { slug?: string; isPublic?: boolean } = {}) => {
    const entity = await db.entity.create({ data: { kind: "SHOW", isPublic: extra.isPublic ?? true } });
    await db.show.create({ data: { id: entity.id, slug: extra.slug, dateYear: 1978, dateMonth: 5, dateDay: day, showTypeId: await showTypeId() } });
    return entity.id;
  };

  it("names the shows before and after in the show order, a private one too, with the slug and ID", async () => {
    const before = await addShowOn(22, { isPublic: false });
    const after = await addShowOn(24, { slug: "1978-05-24" });
    await addShowOn(30);
    await db.show.update({ where: { id: showId }, data: { slug: "1978-05-23" } });
    const show = await load();
    expect(show.slug).toBe("1978-05-23");
    expect(show.id).toBe(showId);
    // HSA-516: opened with no index params, the steps follow the Shows index as it opens: the show order.
    expect(await indexSteps(`/admin/shows/${showId}`, new URLSearchParams(), db)).toEqual({
      previous: { href: `/admin/shows/${before}`, label: "Show 1978-05-22" },
      next: { href: `/admin/shows/${after}`, label: "Show 1978-05-24" },
    });
  });

  it("has no previous or next show at the ends of the archive, and no slug when the show has none", async () => {
    const show = await load();
    expect(show.slug).toBeNull();
    expect(await indexSteps(`/admin/shows/${showId}`, new URLSearchParams(), db)).toEqual({ previous: null, next: null });
  });
});

describe("words and notes (HSA-372)", () => {
  const record = async (kind: "VERSION" | "PASSAGE" | "VERSION_PASSAGE" | "VARIANT" | "PORTION_ENTRY" | "SEGMENT_VARIANT" | "RENDITION") => (await db.entity.create({ data: { kind } })).id;

  /** "Test Song" with a book text: verse 1, chorus, verse 2, chorus; and one variant of it. */
  async function lyricWork() {
    const book = await record("VERSION");
    await db.version.create({ data: { id: book, workId, name: "Book text" } });
    const passage = async (label: string, role: "VERSE" | "CHORUS") => {
      const id = await record("PASSAGE");
      await db.passage.create({ data: { id, workId, label, role } });
      return id;
    };
    const [v1, chorus, v2] = [await passage("verse 1", "VERSE"), await passage("chorus", "CHORUS"), await passage("verse 2", "VERSE")];
    for (const [i, passageId] of [v1, chorus, v2, chorus].entries()) {
      await db.versionPassage.create({ data: { id: await record("VERSION_PASSAGE"), versionId: book, position: i + 1, passageId, wording: `line one of place ${i + 1}` } });
    }
    const variant = await record("VARIANT");
    await db.variant.create({ data: { id: variant, versionId: book, name: "Test change" } });
    return { book, v1, chorus, v2, variant };
  }

  /** A row of "Test Song" in a new set, on the book text. */
  async function songRow(book: number) {
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, workId, wordsVersion: { id: book, label: "Book text" } }, "Test Song"));
    const id = (await load()).sets[0].segments[0].id;
    return { id, key: `seg-${id}` };
  }

  /** The row's lyric records as stored: the passages covered in order, the variants ticked, the renditions. */
  const stored = async (segmentId: number) => ({
    portion: (await db.portionEntry.findMany({ where: { segmentId }, orderBy: { position: "asc" }, select: { passage: { select: { label: true } } } })).map((e) => e.passage.label),
    ticks: (await db.segmentVariant.findMany({ where: { segmentId }, select: { variantId: true } })).map((t) => t.variantId),
    renditions: await db.rendition.findMany({ where: { segmentId }, orderBy: { id: "asc" }, select: { description: true, passageId: true, portionEntryId: true, change: true, wording: true } }),
  });

  it("ticks a variant, fills in the passages covered, makes a new passage and adds a rendition in one save; it reloads with no change, and Undo takes it back", async () => {
    const w = await lyricWork();
    const row = await songRow(w.book);
    // The pickers: the variants of the words version, and its places in order.
    const version = await versionLyrics(w.book);
    expect(version).toEqual({ variants: [{ id: w.variant, label: "Test change" }], places: [{ id: w.v1, label: "verse 1" }, { id: w.chorus, label: "chorus" }, { id: w.v2, label: "verse 2" }, { id: w.chorus, label: "chorus" }] });

    const base = await open();
    let work = fillFromVersion(tickVariant(base, row.key, version.variants[0], true), row.key, version.places);
    work = addNewPassage(work, row.key, "VERSE", (await workPassages(workId)).passages);
    work = addRendition(work, row.key);
    const secondChorus = liveEntries(work.sets[0].segments[0])[3].key;
    const rendition = lyricsOf(work.sets[0].segments[0]).renditions[0].key;
    work = patchRendition(work, row.key, rendition, { description: "sings the chorus line twice", passage: { ref: `p-${w.chorus}`, label: "chorus" }, entryKey: secondChorus, change: "CHANGED", wording: "line one of the chorus" });
    const changeset = await save(base, work);

    const entries = await db.portionEntry.findMany({ where: { segmentId: row.id }, orderBy: { position: "asc" }, select: { id: true } });
    expect(await stored(row.id)).toEqual({
      portion: ["verse 1", "chorus", "verse 2", "chorus", "verse 3"],
      ticks: [w.variant],
      renditions: [{ description: "sings the chorus line twice", passageId: w.chorus, portionEntryId: entries[3].id, change: "CHANGED", wording: "line one of the chorus" }],
    });
    expect(await db.passage.findFirst({ where: { workId, label: "verse 3" }, select: { role: true, kind: true } })).toEqual({ role: "VERSE", kind: "FIXED" });

    // Reload: the editor reads the same records, and a fresh draft counts no change.
    const data = await load();
    expect(data.sets[0].segments[0].variantTicks).toMatchObject([{ variant: { id: w.variant, label: "Test change" } }]);
    expect(data.sets[0].segments[0].renditions).toMatchObject([{ description: "sings the chorus line twice", passage: { id: w.chorus, label: "chorus" }, portionEntryId: entries[3].id }]);
    const fresh = draftOfData(data);
    expect(buildChanges(fresh, fresh, data.setTypes)).toEqual([]);

    // Undo takes the whole save back, the new passage too.
    expect((await undoAsAdmin(admin, changeset.id)).status).toBe("undone");
    expect(await stored(row.id)).toEqual({ portion: [], ticks: [], renditions: [] });
    expect(await db.passage.count({ where: { workId, label: "verse 3" } })).toBe(0);
  });

  it("removes a passage covered that a rendition names, reorders, unticks and removes a rendition in one save; Undo brings them back", async () => {
    const w = await lyricWork();
    const row = await songRow(w.book);
    const entry = async (position: number, passageId: number) => {
      const id = await record("PORTION_ENTRY");
      await db.portionEntry.create({ data: { id, segmentId: row.id, position, passageId } });
      return id;
    };
    const [, , third] = [await entry(1, w.v1), await entry(2, w.chorus), await entry(3, w.v1)];
    await db.segmentVariant.create({ data: { id: await record("SEGMENT_VARIANT"), segmentId: row.id, variantId: w.variant } });
    const named = await record("RENDITION");
    await db.rendition.create({ data: { id: named, segmentId: row.id, passageId: w.v1, portionEntryId: third, description: "a new last line" } });
    const aside = await record("RENDITION");
    await db.rendition.create({ data: { id: aside, segmentId: row.id, description: "a spoken aside" } });
    const before = await stored(row.id);

    const base = await open();
    let work = leaveOut(base, row.key, `pe-${third}`);
    work = moveEntry(work, row.key, liveEntries(work.sets[0].segments[0])[1].key, -1);
    work = removeRendition(tickVariant(work, row.key, { id: w.variant, label: "Test change" }, false), row.key, `rd-${aside}`);
    const changeset = await save(base, work);
    expect(await stored(row.id)).toEqual({ portion: ["chorus", "verse 1"], ticks: [], renditions: [{ description: "a new last line", passageId: w.v1, portionEntryId: null, change: null, wording: null }] });

    expect((await undoAsAdmin(admin, changeset.id)).status).toBe("undone");
    expect(await stored(row.id)).toEqual(before);
  });
});
