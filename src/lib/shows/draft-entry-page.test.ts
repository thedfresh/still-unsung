import { describe, expect, it } from "vitest";
import { addCitation } from "@/lib/citations/cite";
import { addMention, attachNote, patchMention, removeMention, removeNote, type FoundNote, type PanelMention, type PanelNote } from "@/lib/records/record-panel";
import { draftOfData, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { fillEntryPages, patchEntryPage } from "./draft-entry-page";
import { fillPanels, withPanel } from "./draft-panels";
import type { EditPanel, ShowEditData } from "./edit-types";
import { editSegment, editShowExtras } from "./test-objects";

// HSA-358: an entry's page text and public mark; a mention's date, note, page text, public mark and
// cite; a note attached from elsewhere. Invented data only: show 1, set 20, row 30, bill row 40,
// lineup entry 50, singer entry 60, mention 70 on the show.

const panel = (entityId: number, over: Partial<EditPanel> = {}): EditPanel => ({ entityId, notes: [], mentions: [], citations: [], facts: { links: [], changes: [] }, ...over });
const storedMention: PanelMention = {
  key: "ref-70", id: 70, rev: 2, referenceKindId: 1, targetKind: "work", target: { id: 4, label: "Song" }, saidBy: null, certainty: "CONFIRMED",
  date: "1980-02", dateAsWritten: "", dateCertainty: "CONFIRMED", note: "", pageText: "", publicMark: true, removed: false,
};
const sharedNote: PanelNote = { key: "note-9", noteId: 109, noteRev: 1, attachmentId: 9, body: "Shared.", publicMark: false, elsewhere: [], removed: false };
const panels = (): Record<string, EditPanel> => ({
  show: panel(1, { mentions: [storedMention], notes: [sharedNote] }),
  "set-20": panel(20),
  "seg-30": panel(30),
  "bill-40": panel(40),
  "lu-50": panel(50),
  "vo-60": panel(60),
  "ref-70": panel(70),
});
const show = (): ShowEditData => ({
  ...editShowExtras(),
  panels: panels(),
  id: 1, rev: 1, title: "Show", year: 1980, month: 1, day: 2, dateAsWritten: null, place: null, placeNameId: null, billedAs: null, band: null, status: "TOOK_PLACE",
  bill: [{ id: 40, rev: 3, position: 1, role: "OPENER", certainty: "CONFIRMED", actBandId: null, actPersonId: 8, actName: "Invented Act", actHref: null, pageText: "", publicMark: true }],
  lineup: [{ id: 50, rev: 4, personId: 9, personName: "Invented Guest", absent: false, sings: false, certainty: "CONFIRMED", instruments: [], pageText: "Old words.", publicMark: true }],
  lineupBands: [], instruments: [],
  sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [],
    segments: [editSegment({ vocals: [{ id: 60, rev: 5, personId: 9, personName: "Invented Guest", role: "HARMONY", delivery: null, passage: null, scopeNote: null, pageText: "", publicMark: true }] })] }],
  setTypes: [{ id: 1, label: "Set" }], incompleteReasons: [], defaultWorkKindId: null, publicHref: null, legacy: null,
});
const build = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, [{ id: 1, label: "Set" }], null, [], [], [{ id: 1, label: "mentions" }]);
/** A copy without some fields: a draft kept before they existed. */
const without = <T extends object>(value: T, names: string[]): T => Object.fromEntries(Object.entries(value).filter(([name]) => !names.includes(name))) as T;
const onShow = (doc: DraftDoc, patch: Partial<PanelMention>) => withPanel(doc, "show", (p) => patchMention(p, "ref-70", patch));

describe("an entry's record footer", () => {
  it("sets and clears the page text and public mark of a bill row, a lineup entry and a singer entry, in the entry's own update", () => {
    const base = draftOfData(show());
    const set = ["bill-40", "lu-50", "vo-60"].reduce((d, key) => patchEntryPage(d, key, { pageText: " New words. ", publicMark: false }), base);
    const changes = build(base, set);
    expect(changes.map((c) => c.edits[0])).toEqual([
      { op: "update", type: "BillEntry", id: 40, rev: 3, fields: { pageText: "New words.", isPublic: false } },
      { op: "update", type: "LineupEntry", id: 50, rev: 4, fields: { pageText: "New words.", isPublic: false } },
      { op: "update", type: "VocalEntry", id: 60, rev: 5, fields: { pageText: "New words.", isPublic: false } },
    ]);
    expect(changes[1].lines).toEqual([
      { field: "Page text", before: "Old words.", after: "New words." },
      { field: "Who sees it", before: "Public", after: "Private" },
    ]);
    // Cleared again: no change. The lineup entry's stored text cleared: an update to none.
    expect(build(base, patchEntryPage(set, "bill-40", { pageText: "", publicMark: true })).map((c) => c.key)).toEqual(["lu-50", "vo-60"]);
    expect(build(base, patchEntryPage(base, "lu-50", { pageText: "" }))[0].edits[0]).toMatchObject({ fields: { pageText: null } });
  });

  it("a kept draft from before the footer takes the stored values, so nothing reads as changed", () => {
    const stored = draftOfData(show());
    const old: DraftDoc = { ...stored, lineup: stored.lineup.map((entry) => without(entry, ["pageText", "publicMark"])) };
    const filled = fillEntryPages(old, stored);
    expect(filled.lineup[0]).toMatchObject({ pageText: "Old words.", publicMark: true });
    expect(build(stored, filled)).toEqual([]);
  });
});

describe("a mention's date, note, page text, public mark and cite", () => {
  it("lists and saves each field that changed, and a date the box cannot read is an error", () => {
    const base = draftOfData(show());
    const [change] = build(base, onShow(base, { date: "1980-02-04 to 06", dateCertainty: "POSSIBLE", note: "Verse 2.", pageText: "Words.", publicMark: false }));
    expect(change.edits).toEqual([
      { op: "update", type: "Reference", id: 70, rev: 2, fields: { dateDay: 4, dateEndYear: 1980, dateEndMonth: 2, dateEndDay: 6, dateCertainty: "POSSIBLE", note: "Verse 2.", pageText: "Words.", isPublic: false } },
    ]);
    expect(change.lines.map((l) => l.field)).toEqual(["Date", "How sure of the date", "Note", "Page text", "Who sees it"]);
    expect(build(base, onShow(base, { date: "1980-13" }))[0].error).toMatch(/^Date: /);
    // Set back: no change.
    expect(build(base, onShow(onShow(base, { note: "x" }), { note: "" }))).toEqual([]);
  });

  // HSA-364: a stored date the box cannot read is compared as the stored columns, not as no date.
  it("a stored date the box cannot read is no change while it stays, and clearing it writes no date", () => {
    const odd = { ...storedMention, date: "1980-13" };
    const base = draftOfData({ ...show(), panels: { ...panels(), show: panel(1, { mentions: [odd], notes: [sharedNote] }) } });
    expect(build(base, onShow(base, { note: "x" }))[0].edits).toEqual([{ op: "update", type: "Reference", id: 70, rev: 2, fields: { note: "x" } }]);
    const [cleared] = build(base, onShow(base, { date: "" }));
    expect(cleared.error).toBeUndefined();
    expect(cleared.edits).toEqual([{ op: "update", type: "Reference", id: 70, rev: 2, fields: { dateYear: null, dateMonth: null, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null } }]);
  });

  it("a new mention sends only the fields that are not a new record's", () => {
    const base = draftOfData(show());
    const work = withPanel(base, "set-20", (p, newKey) => {
      const made = addMention(p, newKey("ref"), 1);
      return patchMention(made, made.mentions[0].key, { target: { id: 4, label: "Song" }, date: "1981" });
    });
    const [change] = build(base, work);
    expect(change.edits).toEqual([{ op: "create", type: "Reference", fields: { fromId: 20, toId: 4, referenceKindId: 1, saidById: null, certainty: "CONFIRMED", dateYear: 1981 } }]);
    expect(change.lines.map((l) => l.field)).toEqual(["Kind", "Record", "How sure", "Date"]);
  });

  it("cites the mention's own record, and a removed mention takes its stored citations", () => {
    const base = draftOfData(show());
    const by = { sourceId: 3, recordingId: null, contributorId: null, label: "an invented source" };
    const cited = withPanel(base, "ref-70", (p, newKey) => ({ ...p, citations: addCitation(p.citations, newKey("cite"), null, { by, place: "", citedOn: "", excerpt: "", note: "" }) }));
    const [cite] = build(base, cited);
    expect(cite.title).toBe("Citation of the whole of the mention of Song on the show");
    expect(cite.edits[0]).toMatchObject({ op: "create", type: "Citation", fields: { entityId: 70 } });
    // Removed: the mention's new citation does not save; the delete takes what is stored.
    const stored = draftOfData({ ...show(), panels: { ...panels(), "ref-70": panel(70, { citations: cited.panels["ref-70"].citations.map((c) => ({ ...c, id: 5, key: "cite-5" })) }) } });
    const [removal] = build(stored, withPanel(stored, "show", (p) => removeMention(p, "ref-70")));
    expect(removal.edits).toEqual([{ op: "delete", type: "Reference", id: 70, rev: 2, withParts: true }]);
    expect(removal.lines).toContainEqual({ field: "Also deleted", before: "1 citation", after: null });
  });

  it("a kept draft from before these fields takes the stored ones, and the mention's panel", () => {
    const stored = draftOfData(show());
    const oldMention = without(storedMention, ["date", "dateAsWritten", "dateCertainty", "note", "pageText", "publicMark"]) as PanelMention;
    const old = { ...stored, panels: { ...without(stored.panels, ["ref-70"]), show: { ...stored.panels.show, mentions: [oldMention] } } };
    const filled = fillPanels(old, stored);
    expect(filled.panels.show.mentions[0]).toEqual(storedMention);
    expect(filled.panels["ref-70"]).toBeDefined();
    expect(build(stored, filled)).toEqual([]);
  });
});

describe("a note attached from elsewhere", () => {
  const found: FoundNote = { noteId: 300, noteRev: 2, body: "A remark kept elsewhere.", publicMark: true, attachedTo: ["Show 1979-01-01"] };

  it("makes only the attachment; removed before the save, it is no change", () => {
    const base = draftOfData(show());
    const work = withPanel(base, "bill-40", (p, newKey) => attachNote(p, newKey("note"), found));
    const [change] = build(base, work);
    expect(change).toMatchObject({ kind: "new", title: 'The note "A remark kept elsewhere." on Invented Act on the bill', edits: [{ op: "create", type: "NoteAttachment", fields: { noteId: 300, entityId: 40 } }] });
    expect(work.panels["bill-40"].notes[0].elsewhere).toEqual(["Show 1979-01-01"]);
    expect(build(base, withPanel(work, "bill-40", (p) => removeNote(p, p.notes[0].key)))).toEqual([]);
  });

  it("a note the record has is not attached twice; a removed copy comes back", () => {
    const base = draftOfData(show());
    const again = { ...found, noteId: 109 };
    expect(withPanel(base, "show", (p, newKey) => attachNote(p, newKey("note"), again)).panels.show.notes).toHaveLength(1);
    const removed = withPanel(base, "show", (p) => removeNote(p, "note-9"));
    expect(withPanel(removed, "show", (p, newKey) => attachNote(p, newKey("note"), again)).panels.show.notes[0].removed).toBe(false);
  });

  it("a Note whose only stored copy is removed while it is attached elsewhere stays", () => {
    const base = draftOfData(show());
    const moved = withPanel(withPanel(base, "show", (p) => removeNote(p, "note-9")), "set-20", (p, newKey) => attachNote(p, newKey("note"), { ...found, noteId: 109 }));
    const removal = build(base, moved).find((c) => c.key === "note-9")!;
    expect(removal.edits).toEqual([{ op: "delete", type: "NoteAttachment", id: 9 }]);
  });
});
