import { describe, expect, it } from "vitest";
import { addMention, addNote, patchMention, patchNote, removeNote, setTargetKind, type PanelNote } from "@/lib/records/record-panel";
import { publicMarkField } from "@/lib/data/visibility/filters";
import { addCitation, citationsOf, removeCitation, type CitedBy, type PanelCitation } from "@/lib/citations/cite";
import { draftOfData, staleSince, toggleChange, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { patchSet, removeBill } from "./draft-ops";
import { removeEntry } from "./draft-lineup";
import { fillPanels, newSourcesInDraft, withPanel } from "./draft-panels";
import { removeVocal } from "./draft-vocals";
import { rebaseAfterSave } from "./draft-rebase";
import type { EditPanel, ShowEditData } from "./edit-types";
import { editSegment, editShowData } from "./test-objects";

// Invented data only: one show (1) with one set (20) and one song row (30).

const panel = (entityId: number, notes: PanelNote[] = []): EditPanel => ({ entityId, notes, mentions: [], citations: [], facts: { links: [], changes: [] } });
const storedNote = (attachmentId: number, body: string, elsewhere: string[] = []): PanelNote => ({
  key: `note-${attachmentId}`, noteId: attachmentId + 100, noteRev: 1, attachmentId, body, publicMark: false, elsewhere, removed: false,
});
const show = (panels: Record<string, EditPanel> = { show: panel(1), "set-20": panel(20), "seg-30": panel(30) }): ShowEditData =>
  editShowData({
    status: "TOOK_PLACE",
    panels,
    sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [editSegment()] }],
  });
const build = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, [{ id: 1, label: "Set" }], null, [], [], [{ id: 1, label: "mentions" }, { id: 2, label: "quotes" }]);
const withNote = (doc: DraftDoc, key: string, body: string) => withPanel(doc, key, (p, newKey) => addNote(p, newKey("note"), body, false));

describe("the record panel of the show, a set and a segment", () => {
  it("makes a new note and its attachment to the right record, and names the record in the title", () => {
    const base = draftOfData(show());
    const work = withNote(withNote(base, "set-20", "On the set."), "seg-30", "On the song.");
    const changes = build(base, work);
    expect(changes.map((c) => c.title)).toEqual(["The new note on set 1", 'The new note on "Song" (set 1)']);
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

  describe("a note shared by the show and set 1", () => {
    const shared = (attachmentId: number, body = "Shared.", noteRev = 1): PanelNote => ({ ...storedNote(attachmentId, body), noteId: 200, noteRev, elsewhere: ["the other one"] });
    const stored = (body = "Shared.", noteRev = 1) => show({ show: panel(1, [shared(5, body, noteRev)]), "set-20": panel(20, [shared(6, body, noteRev)]), "seg-30": panel(30) });
    const start = () => draftOfData(stored());

    it("is one value in the draft: an edit in one panel edits every copy, with one update", () => {
      const base = start();
      const work = withPanel(base, "set-20", (p) => patchNote(p, "note-6", { body: "Billed as the band.", publicMark: true }));
      expect(work.panels.show.notes[0]).toMatchObject({ body: "Billed as the band.", publicMark: true });
      const changes = build(base, work);
      expect(changes).toHaveLength(1);
      expect(changes[0].edits).toEqual([{ op: "update", type: "Note", id: 200, rev: 1, fields: { body: "Billed as the band.", ...publicMarkField(true) } }]);
      // Edited in both panels one after the other: still one update.
      const twice = withPanel(work, "show", (p) => patchNote(p, "note-5", { body: "Billed as the band, again." }));
      expect(build(base, twice).flatMap((c) => c.edits)).toHaveLength(1);
    });

    it("keeps the new text after a save of only the note change, and its next change list is empty", () => {
      const base = start();
      const work = withPanel(withNote(base, "show", "Not yet."), "show", (p) => patchNote(p, "note-5", { body: "New text." }));
      const changes = build(base, work);
      const update = changes.find((c) => c.key === "note-5")!;
      const fresh = show({ show: panel(1, [shared(5, "New text.", 2)]), "set-20": panel(20, [shared(6, "New text.", 2)]), "seg-30": panel(30) });
      const next = rebaseAfterSave(base, work, changes, new Set([update.key]), fresh)!;
      expect(next.work.panels["set-20"].notes[0]).toMatchObject({ body: "New text.", noteRev: 2 });
      expect(build(next.base, next.work).map((c) => c.title)).toEqual(["The new note on the show"]);
    });

    it("keeps the old base of a note whose update did not save, so a later save still sees its version", () => {
      const base = start();
      const work = withNote(withPanel(base, "show", (p) => patchNote(p, "note-5", { body: "Mine." })), "set-20", "Other.");
      const changes = build(base, work);
      const other = changes.find((c) => c.kind === "new")!;
      const fresh = show({ show: panel(1, [shared(5)]), "set-20": panel(20, [shared(6), storedNote(60, "Other.")]), "seg-30": panel(30) });
      const next = rebaseAfterSave(base, work, changes, new Set([other.key]), fresh)!;
      expect(build(next.base, next.work).flatMap((c) => c.edits)).toEqual([{ op: "update", type: "Note", id: 200, rev: 1, fields: { body: "Mine." } }]);
    });

    it("keeps an edit made while the other copy is removed, when that removal is undone", () => {
      const base = start();
      const removed = withPanel(base, "show", (p) => removeNote(p, "note-5"));
      const edited = withPanel(removed, "set-20", (p) => patchNote(p, "note-6", { body: "Edited." }));
      const work = withPanel(edited, "show", (p) => removeNote(p, "note-5", false));
      expect(work.panels.show.notes[0].body).toBe("Edited.");
      expect(build(base, work).flatMap((c) => c.edits)).toEqual([{ op: "update", type: "Note", id: 200, rev: 1, fields: { body: "Edited." } }]);
    });

    it("gives an unsaved removal the stored version after the Note's update saved", () => {
      const base = start();
      const work = withPanel(withPanel(base, "show", (p) => patchNote(p, "note-5", { body: "New text." })), "set-20", (p) => removeNote(p, "note-6"));
      const changes = build(base, work);
      const update = changes.find((c) => c.key === "note-5")!;
      const fresh = show({ show: panel(1, [shared(5, "New text.", 2)]), "set-20": panel(20, [shared(6, "New text.", 2)]), "seg-30": panel(30) });
      const next = rebaseAfterSave(base, work, changes, new Set([update.key]), fresh)!;
      expect(next.base.panels["set-20"].notes[0]).toMatchObject({ body: "New text.", noteRev: 2 });
      const both = build(next.base, withPanel(next.work, "show", (p) => removeNote(p, "note-5")));
      expect(both.flatMap((c) => c.edits)).toContainEqual({ op: "delete", type: "Note", id: 200, rev: 2 });
    });

    it("removes from both panels together: one Note delete, and each removal needs the other", () => {
      const base = start();
      const work = withPanel(withPanel(base, "show", (p) => removeNote(p, "note-5")), "set-20", (p) => removeNote(p, "note-6"));
      const [first, second] = build(base, work);
      expect(first.needs).toEqual(["note-6"]);
      expect(second.needs).toEqual(["note-5"]);
      expect(second.edits.map((e) => e.type)).toEqual(["NoteAttachment", "Note"]);
      expect(toggleChange([first, second], new Set(["note-5", "note-6"]), "note-5", false).size).toBe(0);
    });

    it("tells the other copy where the note is attached after a save of one removal", () => {
      const base = start();
      const work = withPanel(base, "show", (p) => removeNote(p, "note-5"));
      const changes = build(base, work);
      const fresh = show({ show: panel(1), "set-20": panel(20, [{ ...shared(6), elsewhere: [] }]), "seg-30": panel(30) });
      const next = rebaseAfterSave(base, work, changes, new Set(["note-5"]), fresh)!;
      expect(next.work.panels["set-20"].notes[0].elsewhere).toEqual([]);
      expect(next.base.panels["set-20"].notes[0].elsewhere).toEqual([]);
      const removed = build(next.base, withPanel(next.work, "set-20", (p) => removeNote(p, "note-6")));
      expect(removed[0].edits.map((e) => e.type)).toEqual(["NoteAttachment", "Note"]);
    });

    it("counts the attachments a deleted set takes: the show's removal deletes the Note, and needs the set delete", () => {
      const base = start();
      const work = withPanel(patchSet(base, "set-20", { removed: true }), "show", (p) => removeNote(p, "note-5"));
      const changes = build(base, work);
      const removal = changes.find((c) => c.key === "note-5")!;
      expect(removal.edits.map((e) => e.type)).toEqual(["NoteAttachment", "Note"]);
      expect(removal.needs).toEqual(["set-20"]);
      // Without the show's removal, the set delete alone leaves the note on the show.
      expect(build(base, patchSet(base, "set-20", { removed: true })).some((c) => c.key === "note-5")).toBe(false);
    });
  });

  it("switches a stored mention of another kind of record to a kind and back", () => {
    const base = panel(1);
    const mention = { key: "ref-9", id: 9, rev: 1, referenceKindId: 1, targetKind: null, target: { id: 4, label: "A thing" }, saidBy: null, certainty: "CONFIRMED", removed: false };
    const first = setTargetKind({ ...base, mentions: [mention] } as never, "ref-9", "work");
    expect(first.mentions[0]).toMatchObject({ targetKind: "work", target: null, otherTarget: { id: 4 } });
    const second = setTargetKind(setTargetKind(first, "ref-9", "band"), "ref-9", null);
    expect(second.mentions[0]).toMatchObject({ targetKind: null, target: { id: 4 }, otherTarget: null });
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
    expect(build(next.base, next.work).map((c) => c.title)).toEqual(["The new note on set 1"]);
  });

  it("sees a stored note changed since the draft began", () => {
    const base = draftOfData(show({ show: panel(1, [storedNote(5, "Old.")]) }));
    const now = draftOfData(show({ show: panel(1, [{ ...storedNote(5, "New."), noteRev: 2 }]) }));
    expect(staleSince(base, now)).toMatchObject({ notes: 1 });
    const edited = withPanel(base, "show", (p) => patchNote(p, "note-5", { body: "Mine." }));
    expect(build(base, edited)[0]).toMatchObject({ kind: "changed", edits: [{ op: "update", type: "Note", id: 105, rev: 1, fields: { body: "Mine." } }] });
  });

  describe("citations of one fact (HSA-230)", () => {
    const source: CitedBy = { sourceId: 7, recordingId: null, contributorId: null, label: 'source "Test Flyer"' };
    const cite = (doc: DraftDoc, key: string, aspect: string, place = "") => withPanel(doc, key, (p, newKey) => ({ ...p, citations: addCitation(p.citations, newKey("cite"), aspect, { by: source, place, citedOn: "", excerpt: "", note: "" }) }));
    const storedCitation = (id: number, aspect: string): PanelCitation => ({ key: `cite-${id}`, id, rev: 1, aspect, ...source, place: "", citedOn: "", excerpt: "", note: "", removed: false });

    it("writes a citation of the right aspect on the right record, and names the fact in the title", () => {
      const base = draftOfData(show());
      const work = cite(cite(cite(base, "show", "SHOW_DATE", " p. 4 "), "set-20", "SET_TYPE"), "seg-30", "SEGMENT_JOIN");
      const changes = build(base, work);
      expect(changes.map((c) => c.title)).toEqual(["Citation of the date of the show", "Citation of the set type of set 1", 'Citation of how "Song" (set 1) runs into the next']);
      expect(changes.map((c) => c.edits)).toEqual([
        [{ op: "create", type: "Citation", fields: { entityId: 1, aspect: "SHOW_DATE", sourceId: 7, place: "p. 4", note: null } }],
        [{ op: "create", type: "Citation", fields: { entityId: 20, aspect: "SET_TYPE", sourceId: 7, place: null, note: null } }],
        [{ op: "create", type: "Citation", fields: { entityId: 30, aspect: "SEGMENT_JOIN", sourceId: 7, place: null, note: null } }],
      ]);
      expect(changes[0].lines).toEqual([
        { field: "Supported by", before: null, after: 'source "Test Flyer"' },
        { field: "Where in it", before: null, after: "p. 4" },
      ]);
    });

    it("counts net differences: a new citation removed again, or a stored one removed and kept, is no change", () => {
      const base = draftOfData(show({ show: { ...panel(1), citations: [storedCitation(9, "SHOW_PLACE")] }, "set-20": panel(20), "seg-30": panel(30) }));
      expect(build(base, base)).toEqual([]);
      const added = cite(base, "show", "SHOW_DATE");
      const dropped = withPanel(added, "show", (p) => ({ ...p, citations: removeCitation(p.citations, p.citations[1].key) }));
      expect(dropped.panels.show.citations).toHaveLength(1);
      expect(build(base, dropped)).toEqual([]);
      const removed = withPanel(base, "show", (p) => ({ ...p, citations: removeCitation(p.citations, "cite-9") }));
      expect(build(base, removed).map((c) => c.edits)).toEqual([[{ op: "delete", type: "Citation", id: 9, rev: 1 }]]);
      expect(build(base, withPanel(removed, "show", (p) => ({ ...p, citations: removeCitation(p.citations, "cite-9", false) })))).toEqual([]);
      expect(citationsOf(removed.panels.show.citations, "SHOW_PLACE")).toEqual([]);
    });

    it("gives a saved citation its stored key after a partial save, and keeps the unsaved one", () => {
      const base = draftOfData(show());
      const work = cite(cite(base, "show", "SHOW_DATE"), "set-20", "SET_BAND");
      const changes = build(base, work);
      const fresh = show({ show: { ...panel(1), citations: [storedCitation(70, "SHOW_DATE")] }, "set-20": panel(20), "seg-30": panel(30) });
      const next = rebaseAfterSave(base, work, changes, new Set([changes[0].key]), fresh)!;
      expect(next.work.panels.show.citations[0]).toMatchObject({ key: "cite-70", id: 70 });
      expect(build(next.base, next.work).map((c) => c.title)).toEqual(["Citation of the band of set 1"]);
    });

    describe("a source made in the cite form (HSA-407)", () => {
      const made = (id: number, title: string): CitedBy => ({ sourceId: id, recordingId: null, contributorId: null, label: `source "${title}"`, sourceTitle: title });
      const citeNew = (doc: DraftDoc, key: string, aspect: string, by: CitedBy) =>
        withPanel(doc, key, (p, newKey) => ({ ...p, citations: addCitation(p.citations, newKey("cite"), aspect, { by, place: "", citedOn: "", excerpt: "", note: "" }) }));
      const newSource = (doc: DraftDoc) => build(draftOfData(show()), doc).filter((c) => c.title.startsWith("New source"));

      it("gives two citations with one typed title one New source change, before the citations", () => {
        const base = draftOfData(show());
        const work = citeNew(citeNew(base, "show", "SHOW_DATE", made(-1, "Invented Flyer")), "set-20", "SET_TYPE", made(-1, "Invented Flyer"));
        expect(newSourcesInDraft(work)).toEqual([{ id: -1, label: "Invented Flyer" }]);
        const changes = build(base, work);
        expect(changes.map((c) => c.key)).toEqual(["ns-1", expect.any(String), expect.any(String)]);
        expect(newSource(work)).toHaveLength(1);
        expect(changes[0]).toMatchObject({ title: "New source: Invented Flyer", kind: "new", edits: [{ op: "create", type: "Source", ref: "new-source-1", fields: { title: "Invented Flyer" } }] });
        expect(changes[1].needs).toEqual(["ns-1"]);
        expect(changes[1].edits[0].fields).toMatchObject({ sourceId: { ref: "new-source-1" } });
      });

      it("gives each typed title its own source", () => {
        const base = draftOfData(show());
        const work = citeNew(citeNew(base, "show", "SHOW_DATE", made(-1, "Invented Flyer")), "set-20", "SET_TYPE", made(-2, "Invented Poster"));
        expect(newSourcesInDraft(work).map((s) => s.label)).toEqual(["Invented Flyer", "Invented Poster"]);
        expect(newSource(work).map((c) => c.key)).toEqual(["ns-1", "ns-2"]);
      });

      it("makes a new source that a citation names only as its via source (item 201)", () => {
        const base = draftOfData(show());
        const work = citeNew(base, "show", "SHOW_DATE", { ...made(9, "Stored Book"), viaSourceId: -1, viaSourceTitle: "Brand New Site" });
        expect(newSourcesInDraft(work)).toEqual([{ id: -1, label: "Brand New Site" }]);
        const changes = build(base, work);
        expect(changes[0].edits).toEqual([{ op: "create", type: "Source", ref: "new-source-1", fields: { title: "Brand New Site" } }]);
        expect(changes[1]).toMatchObject({ needs: ["ns-1"], edits: [{ fields: { sourceId: 9, viaSourceId: { ref: "new-source-1" } } }] });
      });

      it("gives none for a removed citation, and none for a stored source", () => {
        const base = draftOfData(show());
        const work = citeNew(base, "show", "SHOW_DATE", made(-1, "Invented Flyer"));
        const dropped = withPanel(work, "show", (p) => ({ ...p, citations: removeCitation(p.citations, p.citations[0].key) }));
        expect(newSourcesInDraft(dropped)).toEqual([]);
        expect(build(base, dropped)).toEqual([]);
        expect(newSourcesInDraft(cite(base, "show", "SHOW_DATE"))).toEqual([]);
        // A citation marked removed (a stored one that stays until the save) names no new source either.
        const marked = withPanel(work, "show", (p) => ({ ...p, citations: p.citations.map((c) => ({ ...c, removed: true })) }));
        expect(newSourcesInDraft(marked)).toEqual([]);
      });
    });

    it("opens a draft kept before the citations with each panel's stored citations", () => {
      const stored = draftOfData(show({ show: { ...panel(1), citations: [storedCitation(9, "SHOW_DATE")] }, "set-20": panel(20), "seg-30": panel(30) }));
      const old = { ...stored, panels: Object.fromEntries(Object.entries(stored.panels).map(([key, { citations: _c, ...rest }]) => (void _c, [key, rest]))) } as unknown as DraftDoc;
      const filled = fillPanels(old, stored);
      expect(filled.panels.show.citations).toEqual(stored.panels.show.citations);
      expect(build(stored, filled)).toEqual([]);
    });

    it("drops the citations of a deleted set: the delete takes them", () => {
      const base = draftOfData(show());
      const work = patchSet(cite(base, "set-20", "SET_TYPE"), "set-20", { removed: true });
      expect(build(base, work).some((c) => c.title.startsWith("Citation"))).toBe(false);
    });

    describe("a bill row and a lineup entry cite their own record (HSA-346)", () => {
      const bill = { id: 40, rev: 1, position: 1, role: "OPENER", certainty: "CONFIRMED", actBandId: 3, actPersonId: null, actName: "Test Opener", actHref: null };
      const entry = (id: number, personName: string) => ({ id, rev: 1, personId: id + 100, personName, absent: false, sings: false, certainty: "CONFIRMED", instruments: [] });
      const rows = (citations: PanelCitation[] = []) => {
        const data = show({ show: panel(1), "set-20": panel(20), "seg-30": panel(30), "bill-40": { ...panel(40), citations }, "lu-50": panel(50), "lu-51": panel(51), "lu-52": panel(52) });
        const [set] = data.sets;
        return draftOfData({ ...data, bill: [bill], lineup: [entry(50, "Ann Guest")], sets: [{ ...set, lineup: [entry(51, "Ben Guest")], segments: [{ ...set.segments[0], lineup: [entry(52, "Cy Guest")] }] }] });
      };

      it("writes each citation on the row's own record, with the aspect the Sources view reads, and names the row", () => {
        const base = rows();
        const work = cite(cite(cite(cite(base, "bill-40", "SHOW_BILLING"), "lu-50", "SHOW_LINEUP"), "lu-51", "SHOW_LINEUP"), "lu-52", "SHOW_LINEUP");
        const changes = build(base, work);
        expect(changes.map((c) => c.title)).toEqual([
          "Citation of the billing of Test Opener on the bill",
          "Citation of the lineup of Ann Guest at the show",
          "Citation of the lineup of Ben Guest at set 1",
          'Citation of the lineup of Cy Guest on "Song" (set 1)',
        ]);
        expect(changes.map((c) => c.edits[0])).toEqual([40, 50, 51, 52].map((entityId) => expect.objectContaining({ op: "create", type: "Citation", fields: expect.objectContaining({ entityId }) })));
        expect(changes.map((c) => c.edits[0].fields?.aspect)).toEqual(["SHOW_BILLING", "SHOW_LINEUP", "SHOW_LINEUP", "SHOW_LINEUP"]);
      });

      it("deletes a deleted row with its stored citations, in the row's change, and drops a new one", () => {
        const base = rows([storedCitation(9, "SHOW_BILLING")]);
        // A citation the draft removed before it removed the row is still stored: the row's delete takes it (HSA-352).
        const work = removeBill(cite(withPanel(base, "bill-40", (p) => ({ ...p, citations: removeCitation(p.citations, "cite-9") })), "bill-40", "SHOW_BILLING"), "bill-40");
        const changes = build(base, work);
        expect(changes).toHaveLength(1);
        expect(changes[0].edits).toEqual([{ op: "delete", type: "BillEntry", id: 40, rev: 1, withParts: true }]);
        expect(changes[0].lines).toContainEqual({ field: "Also deleted", before: "1 citation", after: null });
      });

      it("opens a draft kept before the rows had panels with their stored panels", () => {
        const stored = rows([storedCitation(9, "SHOW_BILLING")]);
        const old = { ...stored, panels: { show: stored.panels.show, "set-20": stored.panels["set-20"], "seg-30": stored.panels["seg-30"] } };
        const filled = fillPanels(old, stored);
        expect(filled.panels["bill-40"].citations).toEqual(stored.panels["bill-40"].citations);
        expect(build(stored, filled)).toEqual([]);
      });
    });
  });

  describe("notes and mentions on a bill row, a lineup entry and a singer entry (HSA-352)", () => {
    const bill = { id: 40, rev: 1, position: 1, role: "OPENER", certainty: "CONFIRMED", actBandId: 3, actPersonId: null, actName: "Test Opener", actHref: null };
    const entry = { id: 50, rev: 1, personId: 150, personName: "Ann Guest", absent: false, sings: false, certainty: "CONFIRMED", instruments: [] };
    const vocal = { id: 60, rev: 1, personId: 160, personName: "Dee Singer", role: "HARMONY", delivery: null, passage: null, scopeNote: null };
    const entries = (panels: Record<string, EditPanel> = {}) => {
      const data = show({ show: panel(1), "set-20": panel(20), "seg-30": panel(30), "bill-40": panel(40), "lu-50": panel(50), "vo-60": panel(60), ...panels });
      const [set] = data.sets;
      return draftOfData({ ...data, bill: [bill], lineup: [entry], sets: [{ ...set, segments: [{ ...set.segments[0], vocals: [vocal] }] }] });
    };

    it("attaches a note and a mention to each entry's own record, and names the entry", () => {
      const base = entries();
      const mention = (doc: DraftDoc, key: string) =>
        withPanel(doc, key, (p, newKey) => {
          const made = addMention(p, newKey("ref"), 1);
          return patchMention(made, made.mentions[0].key, { target: { id: 7, label: "Test Person" } });
        });
      const work = mention(withNote(withNote(withNote(base, "bill-40", "On the act."), "lu-50", "On the guest."), "vo-60", "On the singer."), "vo-60");
      const changes = build(base, work);
      expect(changes.map((c) => c.title)).toEqual([
        "The new note on Test Opener on the bill",
        "The new note on Ann Guest at the show",
        'The new note on Dee Singer, harmony on "Song" (set 1)',
        expect.stringContaining('Dee Singer, harmony on "Song" (set 1)'),
      ]);
      expect(changes.slice(0, 3).map((c) => c.edits[1])).toEqual([40, 50, 60].map((entityId) => expect.objectContaining({ op: "create", type: "NoteAttachment", fields: expect.objectContaining({ entityId }) })));
      expect(changes[3].edits[0]).toMatchObject({ op: "create", type: "Reference", fields: { fromId: 60, toId: 7 } });
    });

    it("deletes a removed singer entry with what hangs from it, and counts it", () => {
      const base = entries({ "vo-60": { ...panel(60, [storedNote(8, "On the singer.")]), mentions: [] } });
      const work = removeVocal(base, "seg-30", "vo-60");
      const [change] = build(base, work);
      expect(change.edits).toEqual([{ op: "delete", type: "VocalEntry", id: 60, rev: 1, withParts: true }]);
      expect(change.lines).toContainEqual({ field: "Also deleted", before: "1 note", after: null });
    });

    it("says 'Also unlinked' for a note shared with another record, and does not delete the note", () => {
      const shared: PanelNote = { ...storedNote(8, "Shared."), noteId: 300, elsewhere: ["the show"] };
      const base = entries({ "vo-60": { ...panel(60, [shared, storedNote(9, "Own.")]), mentions: [] } });
      const [change] = build(base, removeVocal(base, "seg-30", "vo-60"));
      expect(change.lines).toContainEqual({ field: "Also deleted", before: "1 note", after: null });
      expect(change.lines).toContainEqual({ field: "Also unlinked", before: "1 note, shared with another record", after: null });
      expect(change.edits).toEqual([{ op: "delete", type: "VocalEntry", id: 60, rev: 1, withParts: true }]);
    });

    it("says that a note added in the draft to a removed entry is not saved", () => {
      const base = entries();
      const work = removeVocal(withNote(base, "vo-60", "Draft remark."), "seg-30", "vo-60");
      const [change] = build(base, work);
      expect(change.lines).toContainEqual({ field: "Not saved", before: "1 note added in this draft", after: null });
    });

    it("a note the show shares with a deleted entry goes once, with both changes saved together", () => {
      const shared = (attachmentId: number): PanelNote => ({ ...storedNote(attachmentId, "Shared."), noteId: 300, elsewhere: ["the other one"] });
      const base = entries({ show: panel(1, [shared(5)]), "lu-50": panel(50, [shared(6)]) });
      const work = removeEntry(withPanel(base, "show", (p) => removeNote(p, "note-5")), "show", "lu-50");
      const changes = build(base, work);
      const note = changes.find((c) => c.key === "note-5")!;
      expect(note.edits).toContainEqual({ op: "delete", type: "Note", id: 300, rev: 1 });
      expect(note.needs).toContain("lu-50");
      expect(changes.find((c) => c.key === "lu-50")!.edits).toEqual([{ op: "delete", type: "LineupEntry", id: 50, rev: 1, withParts: true }]);
    });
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
