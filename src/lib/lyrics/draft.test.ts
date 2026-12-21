import { describe, expect, it } from "vitest";
import { addBasis, addVersion, basisChoices, deleteRefusal, draftOfLyrics, patchPanel, patchVersion, removeBasis, removeVersion, restoreVersion, setDisplay, setGroomed, type LyricsEditData } from "./draft";
import { storedVersion } from "./test-objects";
import { changeProblems, DISPLAY_CHANGE_KEY, lyricsChanges, lyricsEdits } from "./draft-changes";

// Invented data only: "Test Song" and its versions.

const labels = { evidenceKinds: [{ id: 3, label: "published text" }], referenceKinds: [{ id: 1, label: "mentions" }] };

const stored = storedVersion;

const panel = (entityId: number) => ({ entityId, notes: [], mentions: [], citations: [], facts: { links: [], changes: [] } });

function data(): LyricsEditData {
  return {
    workId: 10,
    workRev: 4,
    title: "Test Song",
    displayVersionId: 20,
    lyricsGroomed: false,
    versions: [stored(20, "book words", { wordsFrom: "BOOK", wordsSource: { id: 5, label: "Test Book" }, wordsPlace: "p. 12" }), stored(21, "sung words", { basedOn: [{ id: 30, rev: 2, basedOnId: 20 }] })],
    passages: [],
    variants: [],
    renditions: [],
    panels: { "ver-20": panel(20), "ver-21": panel(21) },
    referenceKinds: labels.referenceKinds,
    evidenceKinds: labels.evidenceKinds,
    recordings: [],
    history: [],
  };
}

describe("draftOfLyrics", () => {
  it("keys each version and its based-on entries, and keeps the default; the same draft makes no change", () => {
    const doc = draftOfLyrics(data());
    expect(doc.displayKey).toBe("ver-20");
    expect(doc.versions.map((v) => v.key)).toEqual(["ver-20", "ver-21"]);
    expect(doc.versions[1].basedOn).toEqual([{ key: "basis-30", id: 30, rev: 2, basedOnKey: "ver-20", removed: false }]);
    expect(doc.versions[0]).not.toHaveProperty("uses");
    expect(doc.panels["ver-20"]).not.toHaveProperty("facts");
    expect(lyricsChanges(doc, doc, labels)).toEqual([]);
  });
});

describe("a citation of a version that names a new source and a new person (HSA-454)", () => {
  it("makes each once, before the citation that uses it", () => {
    const base = draftOfLyrics(data());
    const cite = (key: string) => ({ key, id: null, rev: 0, aspect: null, sourceId: -1, recordingId: null, contributorId: -1, label: "", sourceTitle: "Test Flyer", contributorName: "Pat Taper", place: "", citedOn: "", excerpt: "", note: "", removed: false });
    let doc = patchPanel(base, "ver-20", (p) => ({ ...p, citations: [cite("cite-new-a")] }));
    doc = patchPanel(doc, "ver-21", (p) => ({ ...p, citations: [cite("cite-new-b")] }));
    const edits = lyricsEdits(lyricsChanges(base, doc, labels));
    expect(edits.slice(0, 2)).toEqual([
      { op: "create", type: "Source", ref: "new-source-1", fields: { title: "Test Flyer" } },
      { op: "create", type: "Person", ref: "new-person-1", fields: { name: "Pat Taper" } },
    ]);
    expect(edits.filter((e) => e.type === "Citation")).toHaveLength(2);
    expect(edits.filter((e) => e.op === "create" && (e.type === "Source" || e.type === "Person"))).toHaveLength(2);
  });

  it("makes a new source that a citation names only as its via source (item 201)", () => {
    const base = draftOfLyrics(data());
    const cited = { key: "cite-new-a", id: null, rev: 0, aspect: null, sourceId: 9, recordingId: null, contributorId: null, viaSourceId: -1, viaSourceTitle: "Brand New Site", label: "", place: "", citedOn: "", excerpt: "", note: "", removed: false };
    const edits = lyricsEdits(lyricsChanges(base, patchPanel(base, "ver-20", (p) => ({ ...p, citations: [cited] })), labels));
    expect(edits[0]).toEqual({ op: "create", type: "Source", ref: "new-source-1", fields: { title: "Brand New Site" } });
    expect(edits[1]).toMatchObject({ type: "Citation", fields: { sourceId: 9, viaSourceId: { ref: "new-source-1" } } });
  });

  it("makes a new person picked as changed by or first known from once, and the version needs them (HSA-513)", () => {
    const base = draftOfLyrics(data());
    const person = { id: -1, label: "Pat Taper" };
    let doc = patchVersion(base, "ver-21", { changedBy: person });
    doc = patchVersion(doc, "ver-20", { firstKnownFrom: { kind: "person", ...person } });
    const changes = lyricsChanges(base, doc, labels);
    expect(changes[0]).toMatchObject({ key: "np-1", edits: [{ op: "create", type: "Person", ref: "new-person-1", fields: { name: "Pat Taper" } }] });
    expect(changes.filter((c) => c.edits.some((e) => e.type === "Person"))).toHaveLength(1);
    const versions = changes.filter((c) => c.edits.some((e) => e.type === "Version"));
    expect(versions.map((c) => c.needs)).toEqual([["np-1"], ["np-1"]]);
    expect(versions.map((c) => c.edits[0].fields)).toEqual([expect.objectContaining({ firstKnownFromId: { ref: "new-person-1" } }), expect.objectContaining({ changedById: { ref: "new-person-1" } })]);
  });
});

describe("lyricsChanges", () => {
  it("makes a new version with a ref, and the default points at that ref after it", () => {
    const base = draftOfLyrics(data());
    const made = addVersion(base, "WORDS");
    let doc = patchVersion(made.doc, made.key, { name: " Test words ", date: "1981-03", firstKnownFrom: { kind: "band", id: 7, label: "Test Band" }, evidenceKindId: 3, wordsFrom: "PERFORMANCES" });
    doc = setDisplay(doc, made.key);
    const changes = lyricsChanges(base, doc, labels);
    expect(changes.map((c) => c.key)).toEqual([made.key, DISPLAY_CHANGE_KEY]);
    expect(changes[0].edits).toEqual([
      {
        op: "create",
        type: "Version",
        ref: made.key,
        fields: { workId: 10, name: "Test words", versionOf: "WORDS", dateYear: 1981, dateMonth: 3, firstKnownFromBandId: 7, evidenceKindId: 3, wordsFrom: "PERFORMANCES" },
      },
    ]);
    expect(changes[0].lines).toEqual(
      expect.arrayContaining([
        { field: "Name", before: null, after: "Test words" },
        { field: "Kind of evidence", before: null, after: "published text" },
        { field: "Words taken from", before: null, after: "his performances" },
      ]),
    );
    expect(changes[1]).toMatchObject({ needs: [made.key], edits: [{ op: "update", type: "Work", id: 10, rev: 4, fields: { displayVersionId: { ref: made.key } } }] });
    expect(changes[1].lines).toEqual([{ field: "Shown by default", before: "book words", after: "Test words" }]);
  });

  it("saves the Lyrics groomed mark (item 192) in the same update of the work as the default; set back, it is no change", () => {
    const base = draftOfLyrics(data());
    expect(base.lyricsGroomed).toBe(false);
    const groomed = setGroomed(base, true);
    const alone = lyricsChanges(base, groomed, labels);
    expect(alone).toEqual([expect.objectContaining({ key: DISPLAY_CHANGE_KEY, title: "Lyrics groomed", lines: [{ field: "Lyrics groomed", before: "No", after: "Yes" }] })]);
    expect(lyricsEdits(alone)).toEqual([{ op: "update", type: "Work", id: 10, rev: 4, fields: { lyricsGroomed: true } }]);
    // With a new default: one update of the work, so its rev is checked once.
    const both = lyricsEdits(lyricsChanges(base, setDisplay(groomed, "ver-21"), labels));
    expect(both).toEqual([{ op: "update", type: "Work", id: 10, rev: 4, fields: { displayVersionId: 21, lyricsGroomed: true } }]);
    expect(lyricsChanges(base, setGroomed(groomed, false), labels)).toEqual([]);
    // A draft kept before the mark existed has none: no change.
    expect(lyricsChanges(base, { ...base, lyricsGroomed: undefined }, labels)).toEqual([]);
  });

  it("updates only the facts that changed; set back, it is no change", () => {
    const base = draftOfLyrics(data());
    const doc = patchVersion(base, "ver-21", { displayName: "Sung", wordingReviewed: true, changedBy: { id: 8, label: "Test Person" }, changedByCertainty: "PROBABLE" });
    expect(lyricsEdits(lyricsChanges(base, doc, labels))).toEqual([{ op: "update", type: "Version", id: 21, rev: 1, fields: { displayName: "Sung", wordingReviewed: true, changedById: 8, changedByCertainty: "PROBABLE" } }]);
    const back = patchVersion(doc, "ver-21", { displayName: "", wordingReviewed: false, changedBy: null, changedByCertainty: "CONFIRMED" });
    expect(lyricsChanges(base, back, labels)).toEqual([]);
  });

  it("clears where the words are taken from when a version becomes the tune (rule 27), and a source goes with the book", () => {
    const base = draftOfLyrics(data());
    const tune = patchVersion(base, "ver-20", { versionOf: "TUNE" });
    expect(tune.versions[0]).toMatchObject({ wordsFrom: "", wordsSource: null, wordsPlace: "" });
    expect(lyricsEdits(lyricsChanges(base, tune, labels))[0].fields).toEqual({ versionOf: "TUNE", wordsFrom: null, wordsSourceId: null, wordsPlace: null });
    const sung = patchVersion(base, "ver-20", { wordsFrom: "PERFORMANCES" });
    expect(sung.versions[0]).toMatchObject({ wordsSource: null, wordsPlace: "" });
  });

  it("names the problems that stop a save: no name, a date it cannot read, a book with no source", () => {
    const base = draftOfLyrics(data());
    const made = addVersion(base, "TUNE");
    let doc = patchVersion(made.doc, "ver-21", { date: "not a date" });
    doc = patchVersion(doc, "ver-20", { wordsSource: null });
    expect(changeProblems(lyricsChanges(base, doc, labels))).toEqual([
      "Version: the new version: Give the version a name.",
      "Version: book words: Pick the book the words are taken from.",
      expect.stringMatching(/^Version: sung words: Date: /),
    ]);
  });

  it("adds and removes based-on entries; remove and add again is no change", () => {
    const base = draftOfLyrics(data());
    const removed = removeBasis(base, "ver-21", "basis-30");
    expect(lyricsChanges(base, removed, labels)).toEqual([
      expect.objectContaining({ key: "basis-30", kind: "removed", edits: [{ op: "delete", type: "VersionBasis", id: 30, rev: 2 }] }),
    ]);
    expect(lyricsChanges(base, addBasis(removed, "ver-21", "ver-20"), labels)).toEqual([]);
    expect(basisChoices(base, "ver-21")).toEqual([]);
    const made = addVersion(base, "WORDS");
    const doc = addBasis(patchVersion(made.doc, made.key, { name: "Later words" }), made.key, "ver-21");
    const basis = lyricsChanges(base, doc, labels).find((c) => c.title === "Later words is based on sung words");
    expect(basis).toMatchObject({ kind: "new", needs: [made.key], edits: [{ op: "create", type: "VersionBasis", fields: { versionId: { ref: made.key }, basedOnId: 21 } }] });
  });

  it("deletes a stored version with its parts, after the default is cleared; its based-on entries go with it, and Undo brings all back", () => {
    const base = draftOfLyrics(data());
    const doc = removeVersion(base, "ver-20");
    expect(doc.displayKey).toBeNull();
    expect(doc.versions[1].basedOn[0]).toMatchObject({ removed: true, removedWith: "ver-20" });
    const changes = lyricsChanges(base, doc, labels);
    expect(changes.map((c) => [c.key, c.kind])).toEqual([
      [DISPLAY_CHANGE_KEY, "changed"],
      ["ver-20", "removed"],
    ]);
    expect(changes[0].edits[0].fields).toEqual({ displayVersionId: null });
    expect(changes[1]).toMatchObject({ needs: [DISPLAY_CHANGE_KEY], edits: [{ op: "delete", type: "Version", id: 20, rev: 1, withParts: true }] });
    expect(lyricsChanges(base, restoreVersion(doc, "ver-20", base), labels)).toEqual([]);
  });

  it("drops a new version that is deleted, with what points at it", () => {
    const base = draftOfLyrics(data());
    const made = addVersion(base, "WORDS");
    const doc = removeVersion(setDisplay(addBasis(made.doc, "ver-21", made.key), made.key), made.key);
    expect(doc.displayKey).toBeNull();
    expect(doc.versions.map((v) => v.key)).toEqual(["ver-20", "ver-21"]);
    expect(lyricsChanges(base, setDisplay(doc, "ver-20"), labels)).toEqual([]);
  });

  it("saves a version's citations, notes and page text through its panel and footer", () => {
    const base = draftOfLyrics(data());
    let doc = patchPanel(base, "ver-20", (p, newKey) => ({ ...p, notes: [...p.notes, { key: newKey("note"), noteId: null, noteRev: 0, attachmentId: null, body: "A note.", publicMark: false, elsewhere: [], removed: false }] }));
    doc = patchVersion(doc, "ver-20", { pageText: "About this text.", publicMark: false });
    const changes = lyricsChanges(base, doc, labels);
    expect(changes.map((c) => c.title)).toEqual(["Version: book words", 'The new note on version "book words"']);
    expect(changes[0].edits[0].fields).toEqual({ pageText: "About this text.", isPublic: false });
  });
});

describe("deleteRefusal", () => {
  it("says what keeps a version: rows, places and variants", () => {
    expect(deleteRefusal({ rows: 0, places: 0, variants: 0 })).toBeNull();
    expect(deleteRefusal({ rows: 2, places: 13, variants: 1 })).toBe("It cannot be deleted while it is used by 2 rows, 13 places and 1 variant.");
    expect(deleteRefusal({ rows: 1, places: 0, variants: 0 })).toBe("It cannot be deleted while it is used by 1 row.");
  });
});
