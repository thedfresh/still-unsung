import { describe, expect, it } from "vitest";
import { addMention, addNote, patchMention, patchNote, removeNote, type PanelNote } from "@/lib/records/record-panel";
import { draftOfData, staleSince, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { patchSet } from "./draft-ops";
import { fillPanels, withPanel } from "./draft-panels";
import { rebaseAfterSave } from "./draft-rebase";
import type { EditPanel, ShowEditData } from "./edit-types";
import { editSegment, editShowExtras } from "./test-objects";

// Invented data only: one show (1) with one set (20) and one song row (30).

const panel = (entityId: number, notes: PanelNote[] = []): EditPanel => ({ entityId, notes, mentions: [], facts: { links: [], changes: [] } });
const storedNote = (attachmentId: number, body: string, elsewhere: string[] = []): PanelNote => ({
  key: `note-${attachmentId}`, noteId: attachmentId + 100, noteRev: 1, attachmentId, body, publicMark: false, elsewhere, removed: false,
});
const show = (panels: Record<string, EditPanel> = { show: panel(1), "set-20": panel(20), "seg-30": panel(30) }): ShowEditData => ({
  ...editShowExtras(),
  panels,
  id: 1,
  rev: 1,
  title: "Show",
  year: 1980,
  month: 1,
  day: 2,
  dateAsWritten: null,
  place: null,
  placeNameId: null,
  billedAs: null,
  band: null,
  status: "TOOK_PLACE",
  bill: [],
  lineup: [],
  lineupBands: [],
  instruments: [],
  sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, lineup: [], segments: [editSegment()] }],
  setTypes: [{ id: 1, label: "Set" }],
  incompleteReasons: [],
  defaultWorkKindId: null,
  publicHref: null,
  legacy: null,
});
const build = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, [{ id: 1, label: "Set" }], null, [], [], [{ id: 1, label: "mentions" }, { id: 2, label: "quotes" }]);
const withNote = (doc: DraftDoc, key: string, body: string) => withPanel(doc, key, (p, newKey) => addNote(p, newKey("note"), body, false));

describe("the record panel of the show, a set and a segment", () => {
  it("makes a new note and its attachment to the right record, and names the record in the title", () => {
    const base = draftOfData(show());
    const work = withNote(withNote(base, "set-20", "On the set."), "seg-30", "On the song.");
    const changes = build(base, work);
    expect(changes.map((c) => c.title)).toEqual(['Note 1 on set 1', 'Note 1 on "Song" (set 1)']);
    expect(changes[0].edits[1]).toMatchObject({ op: "create", type: "NoteAttachment", fields: { entityId: 20 } });
    expect(changes[1].edits[1]).toMatchObject({ op: "create", type: "NoteAttachment", fields: { entityId: 30 } });
    expect(new Set(changes.map((c) => c.key)).size).toBe(2);
  });

  it("keeps a shared note when it leaves one record, and deletes a note no other record uses", () => {
    const base = draftOfData(show({ show: panel(1, [storedNote(5, "Shared.", ["Band \"Test Band\""]), storedNote(6, "Alone.")]) }));
    const work = withPanel(base, "show", (p) => removeNote(removeNote(p, "note-5"), "note-6"));
    const [shared, alone] = build(base, work);
    expect(shared.edits.map((e) => e.type)).toEqual(["NoteAttachment"]);
    expect(alone.edits.map((e) => e.type)).toEqual(["NoteAttachment", "Note"]);
  });

  it("counts no change for stored notes whose body has spaces or a newline at its end", () => {
    const base = draftOfData(show({ show: panel(1, [storedNote(5, "  Padded.\n")]), "set-20": panel(20, [storedNote(6, "Ends with a newline.\n")]), "seg-30": panel(30) }));
    expect(build(base, base)).toEqual([]);
    const edited = withPanel(base, "set-20", (p) => patchNote(p, "note-6", { body: "Ends with a newline.\n\n" }));
    expect(build(base, edited)).toEqual([]);
  });

  it("deletes a note shared by two records of the show once, when both panels remove it", () => {
    const shared = (attachmentId: number): PanelNote => ({ ...storedNote(attachmentId, "Shared."), noteId: 200, elsewhere: ["the other one"] });
    const base = draftOfData(show({ show: panel(1, [shared(5)]), "set-20": panel(20, [shared(6)]), "seg-30": panel(30) }));
    const both = withPanel(withPanel(base, "show", (p) => removeNote(p, "note-5")), "set-20", (p) => removeNote(p, "note-6"));
    const edits = build(base, both).flatMap((c) => c.edits);
    expect(edits.filter((e) => e.type === "NoteAttachment")).toHaveLength(2);
    expect(edits.filter((e) => e.type === "Note")).toEqual([{ op: "delete", type: "Note", id: 200, rev: 1 }]);
    // One panel alone leaves the note: the other attachment stays.
    const one = withPanel(base, "show", (p) => removeNote(p, "note-5"));
    expect(build(base, one).flatMap((c) => c.edits).map((e) => e.type)).toEqual(["NoteAttachment"]);
  });

  it("asks for a record before a mention saves, and words its kind", () => {
    const base = draftOfData(show());
    let work = withPanel(base, "show", (p, newKey) => addMention(p, newKey("ref"), 2));
    expect(build(base, work)[0].error).toBe("Pick the record it mentions.");
    work = withPanel(work, "show", (p) => patchMention(p, p.mentions[0].key, { target: { id: 4, label: "Song" } }));
    const [change] = build(base, work);
    expect(change.error).toBeUndefined();
    expect(change.lines).toContainEqual({ field: "Kind", before: null, after: "quotes" });
    expect(change.edits).toEqual([{ op: "create", type: "Reference", fields: { fromId: 1, toId: 4, referenceKindId: 2, saidById: null, certainty: "CONFIRMED" } }]);
  });

  it("drops the panel edits of a deleted set: its notes go with it", () => {
    const base = draftOfData(show());
    const work = patchSet(withNote(base, "set-20", "On the set."), "set-20", { removed: true });
    expect(build(base, work).some((c) => c.title.startsWith("Note"))).toBe(false);
  });

  it("gives a saved note its stored key after a partial save, and keeps the unsaved one", () => {
    const base = draftOfData(show());
    const work = withNote(withNote(base, "show", "Saved."), "set-20", "Not yet.");
    const changes = build(base, work);
    const ticked = new Set([changes[0].key]);
    const fresh = show({ show: panel(1, [storedNote(50, "Saved.")]), "set-20": panel(20), "seg-30": panel(30) });
    const next = rebaseAfterSave(base, work, changes, ticked, fresh)!;
    expect(next.work.panels.show.notes[0]).toMatchObject({ key: "note-50", attachmentId: 50 });
    expect(build(next.base, next.work).map((c) => c.title)).toEqual(["Note 1 on set 1"]);
  });

  it("sees a stored note changed since the draft began", () => {
    const base = draftOfData(show({ show: panel(1, [storedNote(5, "Old.")]) }));
    const now = draftOfData(show({ show: panel(1, [{ ...storedNote(5, "New."), noteRev: 2 }]) }));
    expect(staleSince(base, now)).toMatchObject({ notes: 1 });
    const edited = withPanel(base, "show", (p) => patchNote(p, "note-5", { body: "Mine." }));
    expect(build(base, edited)[0]).toMatchObject({ kind: "changed", edits: [{ op: "update", type: "Note", id: 105, rev: 1, fields: { body: "Mine." } }] });
  });

  it("opens a draft kept before the panels with its show notes in the show's panel", () => {
    const stored = draftOfData(show({ show: panel(1, [storedNote(5, "Old.")]) }));
    const { panels: _gone, ...rest } = stored;
    void _gone;
    const old = { ...rest, notes: [{ key: "note-5", noteId: 105, noteRev: 1, attachmentId: 5, body: "Edited.", isPublic: true, alsoAttachedTo: 0, removed: false }] } as unknown as DraftDoc;
    const filled = fillPanels(old, stored);
    expect(filled.panels.show.notes[0]).toMatchObject({ key: "note-5", body: "Edited.", publicMark: true });
    expect(filled.panels["set-20"]).toEqual(stored.panels["set-20"]);
  });
});
