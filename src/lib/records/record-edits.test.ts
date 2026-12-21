import { describe, expect, it } from "vitest";
import type { CitationRow, PanelDraft } from "./edit-types";
import { newCitedEdits, panelEdits, panelNotes } from "./record-edits";
import { addMention, patchMention, type PanelMention, type PanelNote } from "./record-panel";

// Invented data only.

const empty: PanelDraft = { fields: { pageText: "", publicMark: true }, notes: [], citations: [], externalIds: [], references: [] };
const cite = (over: Partial<CitationRow> = {}): CitationRow => ({ key: "cite-new-1", id: null, rev: 0, removed: false, aspect: null, sourceId: 7, recordingId: null, contributorId: null, label: "", place: "", citedOn: "", excerpt: "", note: "", ...over });
const mention = (panelOver: Partial<PanelMention> = {}): PanelMention => {
  const added = addMention({ entityId: 30, notes: [], mentions: [], citations: [] }, "ref-new-1", 2).mentions[0];
  return { ...added, target: { id: 55, label: "A work" }, targetKind: "work", ...panelOver };
};

describe("the shared panel of a record editor (HSA-454)", () => {
  it("saves a citation, with its date and private excerpt, as the show editor does", () => {
    const problems: string[] = [];
    const draft = { ...empty, citations: [cite({ place: "p. 4", citedOn: "2026-12-04", excerpt: " the sentence as written ", note: "clear" })] };
    expect(panelEdits(30, empty, draft, problems)).toEqual([
      { op: "create", type: "Citation", fields: { entityId: 30, aspect: null, sourceId: 7, place: "p. 4", citedOn: "2026-12-04", excerpt: "the sentence as written", note: "clear" } },
    ]);
    expect(problems).toEqual([]);
  });

  it("refuses a cited-on date that cannot be", () => {
    const problems: string[] = [];
    panelEdits(30, empty, { ...empty, citations: [cite({ citedOn: "2026-02-30" })] }, problems);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^Cited on: /);
  });

  it("makes a new source and a new person in the same save, once each, before the citations that use them", () => {
    const problems: string[] = [];
    const draft = {
      ...empty,
      citations: [cite({ sourceId: -1, sourceTitle: "Test Flyer", contributorId: -1, contributorName: "Pat Taper" }), cite({ key: "cite-new-2", sourceId: -1, sourceTitle: "Test Flyer" })],
    };
    const edits = panelEdits(30, empty, draft, problems);
    expect(problems).toEqual([]);
    expect(edits.slice(0, 2)).toEqual([
      { op: "create", type: "Source", ref: "new-source-1", fields: { title: "Test Flyer" } },
      { op: "create", type: "Person", ref: "new-person-1", fields: { name: "Pat Taper" } },
    ]);
    expect(edits.filter((e) => e.type === "Citation")).toHaveLength(2);
    expect(edits[2]).toMatchObject({ fields: { sourceId: { ref: "new-source-1" }, contributorId: { ref: "new-person-1" } } });
  });

  it("makes a new source that a citation names as its via source, and the citation points at it (item 201)", () => {
    const problems: string[] = [];
    const edits = panelEdits(30, empty, { ...empty, citations: [cite({ sourceId: 9, sourceTitle: "Stored Book", viaSourceId: -1, viaSourceTitle: "Brand New Site" })] }, problems);
    expect(problems).toEqual([]);
    expect(edits[0]).toEqual({ op: "create", type: "Source", ref: "new-source-1", fields: { title: "Brand New Site" } });
    expect(edits[1]).toMatchObject({ type: "Citation", fields: { sourceId: 9, viaSourceId: { ref: "new-source-1" } } });
  });

  it("does not make a source that only a removed citation names", () => {
    expect(newCitedEdits([cite({ sourceId: -1, sourceTitle: "Gone", removed: true })])).toEqual([]);
  });

  it("saves a note and attaches a stored note from elsewhere", () => {
    const fresh: PanelNote = { key: "note-new-1", noteId: null, noteRev: 0, attachmentId: null, body: " Written on the road. ", publicMark: true, elsewhere: [], removed: false };
    const found: PanelNote = { key: "note-new-2", noteId: 12, noteRev: 3, attachmentId: null, body: "Stored text", publicMark: false, elsewhere: ["the show"], removed: false };
    const problems: string[] = [];
    const edits = panelEdits(30, empty, { ...empty, notes: [fresh, found] }, problems);
    expect(problems).toEqual([]);
    expect(edits).toContainEqual({ op: "create", type: "Note", ref: "note-new-1", fields: expect.objectContaining({ body: "Written on the road." }) });
    expect(edits).toContainEqual({ op: "create", type: "NoteAttachment", fields: { noteId: 12, entityId: 30 } });
  });

  it("saves a mention with who said it and its date", () => {
    const problems: string[] = [];
    const said = patchMention({ entityId: 30, notes: [], mentions: [mention()], citations: [] }, "ref-new-1", { saidBy: { id: 9, label: "Test Singer" }, date: "1980-02-04" }).mentions;
    const edits = panelEdits(30, empty, { ...empty, references: said }, problems);
    expect(problems).toEqual([]);
    expect(edits).toEqual([
      { op: "create", type: "Reference", fields: expect.objectContaining({ fromId: 30, toId: 55, saidById: 9, dateYear: 1980, dateMonth: 2, dateDay: 4 }) },
    ]);
  });

  it("words a removed mention with what it takes, and names its kind and an outside ID's system", () => {
    const stored = mention({ id: 40, rev: 1, key: "ref-40", referenceKindId: 2 });
    const base = { ...empty, references: [stored] };
    const removed = { ...empty, references: [{ ...stored, removed: true }] };
    const words = { kinds: [{ id: 2, label: "Quoted in" }], systems: [], mentionCitations: { "ref-40": 3 } };
    expect(panelNotes(30, base, removed, words)).toEqual([expect.stringContaining("Also deleted 3 citations")]);
    expect(panelNotes(30, base, removed, words)[0]).toContain("Quoted in");
    expect(panelNotes(30, base, removed, { ...words, mentionCitations: { "ref-40": 0 } })[0]).not.toContain("Also deleted");
    expect(panelNotes(30, base, base, words)).toEqual([]);
  });

  it("asks for the record a mention names", () => {
    const problems: string[] = [];
    panelEdits(30, empty, { ...empty, references: [mention({ target: null })] }, problems);
    expect(problems).toEqual(["Pick the record it mentions."]);
  });
});
