import { describe, expect, it } from "vitest";
import { draftOfLyrics, type LyricsEditData, type StoredPassage, type StoredPlace, type StoredVersion } from "./draft";
import { changeProblems, lyricsChanges, lyricsEdits } from "./draft-changes";
import { LABELS_CHANGE_KEY } from "./draft-place-changes";
import { uniquePositions } from "@/lib/order/list-positions";
import { storedVersion } from "./test-objects";
import { addPassage, insertPlace, joinPlaces, movePlace, movePlaceTo, otherPlacesOf, passageDeleteRefusal, patchPassage, patchPlace, removePassage, removePlace, splitPlace } from "./draft-places";

// Invented data only: "Test Song", its one words version and four places.

const labels = { evidenceKinds: [], referenceKinds: [] };
const V = "ver-20";

const place = (id: number, position: number, passageId: number, wording: string): StoredPlace => ({ id, rev: 1, position, passageId, wording, startsStanza: true, pageText: "", publicMark: true });

function passage(id: number, label: string, role: StoredPassage["role"], uses: Partial<StoredPassage["uses"]> = {}): StoredPassage {
  return { id, rev: 2, label, role, description: "", pageText: "", publicMark: true, uses: { rows: [], variants: [], credits: 0, ...uses } };
}

function version(): StoredVersion {
  return storedVersion(20, "book words", {
    places: [
      place(101, 1, 1, "line one of verse one\nline two of verse one"),
      place(102, 2, 2, "line one of verse two\nline two of verse two"),
      place(103, 3, 3, "line one of the chorus"),
      place(104, 4, 1, "line one of verse one\na changed second line"),
    ],
    uses: { rows: 0, places: 4, variants: 0 },
  });
}

const row = { segmentId: 70, line: "1981-03-14 · Test Band · Test Song", href: "/admin/shows/5#segment-70", through: "PortionEntry" };

function data(): LyricsEditData {
  return {
    workId: 10,
    workRev: 4,
    title: "Test Song",
    displayVersionId: 20,
    lyricsGroomed: false,
    versions: [version()],
    passages: [passage(1, "verse 1", "VERSE"), passage(2, "verse 2", "VERSE", { rows: [row, { ...row, through: "Rendition" }] }), passage(3, "chorus", "CHORUS")],
    variants: [],
    renditions: [],
    panels: {},
    referenceKinds: [],
    evidenceKinds: [],
    recordings: [],
    history: [],
  };
}

const placesOf = (doc: ReturnType<typeof draftOfLyrics>) => doc.versions[0].places;

describe("places in the draft", () => {
  it("reads every place in order, a repeat with its own words; the same draft makes no change", () => {
    const doc = draftOfLyrics(data());
    expect(placesOf(doc).map((p) => p.passageKey)).toEqual(["pas-1", "pas-2", "pas-3", "pas-1"]);
    expect(placesOf(doc)[3].wording).toBe("line one of verse one\na changed second line");
    expect(lyricsChanges(doc, doc, labels)).toEqual([]);
  });

  it("edits the words and the stanza mark of a place: one update with only those columns", () => {
    const base = draftOfLyrics(data());
    const doc = patchPlace(base, V, "place-103", { wording: "line one of the chorus, sung twice", startsStanza: false });
    expect(lyricsEdits(lyricsChanges(base, doc, labels))).toEqual([{ op: "update", type: "VersionPassage", id: 103, rev: 1, fields: { wording: "line one of the chorus, sung twice", startsStanza: false } }]);
  });

  it("inserts a place below another: it needs a passage, then saves after the stored places", () => {
    const base = draftOfLyrics(data());
    const made = insertPlace(base, V, "place-104");
    expect(changeProblems(lyricsChanges(base, made.doc, labels))).toEqual(["Part 5 of book words: Pick the passage sung at this place."]);
    const doc = patchPlace(made.doc, V, made.key, { passageKey: "pas-3", wording: "line one of the chorus" });
    expect(lyricsEdits(lyricsChanges(base, doc, labels))).toEqual([{ op: "create", type: "VersionPassage", ref: made.key, fields: { versionId: 20, position: 5, passageId: 3, wording: "line one of the chorus" } }]);
  });

  it("a new passage picked at a new place is made first, and the place points at its ref", () => {
    const base = draftOfLyrics(data());
    const added = addPassage(base, "BRIDGE");
    const made = insertPlace(added.doc, V, "place-102", added.key);
    const edits = lyricsEdits(lyricsChanges(base, made.doc, labels));
    expect(edits[0]).toEqual({ op: "create", type: "Passage", ref: added.key, fields: { workId: 10, label: "bridge", role: "BRIDGE" } });
    expect(edits.find((e) => e.type === "VersionPassage" && e.op === "create")?.fields).toMatchObject({ passageId: { ref: added.key } });
  });

  it("removes a place: its passage stays, and the place goes with its parts", () => {
    const base = draftOfLyrics(data());
    const doc = removePlace(base, V, "place-104");
    expect(doc.passages.some((p) => p.key === "pas-1")).toBe(true);
    expect(lyricsEdits(lyricsChanges(base, doc, labels))).toEqual([{ op: "delete", type: "VersionPassage", id: 104, rev: 1, withParts: true }]);
  });

  it("reorders with Alt ↑ / Alt ↓ and by drag; the positions never land on a number another place holds", () => {
    const base = draftOfLyrics(data());
    const moved = movePlace(base, V, "place-102", -1);
    expect(placesOf(moved).map((p) => p.key)).toEqual(["place-102", "place-101", "place-103", "place-104"]);
    expect(placesOf(movePlace(base, V, "place-101", -1))).toEqual(placesOf(base));
    expect(placesOf(movePlaceTo(base, V, "place-104", 0)).map((p) => p.key)).toEqual(["place-104", "place-101", "place-102", "place-103"]);
    // Out of order: every place is numbered above the highest stored number.
    expect([...uniquePositions(placesOf(base), placesOf(moved)).values()]).toEqual([5, 6, 7, 8]);
    // In order, with a new place at the end: the stored places keep their numbers.
    const added = insertPlace(base, V, "place-104").doc;
    expect([...uniquePositions(placesOf(base), placesOf(added)).values()]).toEqual([1, 2, 3, 4, 5]);
  });

  it("splits a place into two passages; the first part keeps the passage, the second is a new passage at a new place below", () => {
    const base = draftOfLyrics(data());
    const doc = splitPlace(base, V, "place-102", 1);
    const places = placesOf(doc);
    expect(places.map((p) => p.wording)).toEqual(["line one of verse one\nline two of verse one", "line one of verse two", "line two of verse two", "line one of the chorus", "line one of verse one\na changed second line"]);
    const added = doc.passages.at(-1)!;
    expect(places[2]).toMatchObject({ id: null, passageKey: added.key, startsStanza: false });
    expect(added).toMatchObject({ id: null, role: "VERSE" });
  });

  it("splitting a passage that sits at two places keeps it on the first part by default, or splits it there too", () => {
    const base = draftOfLyrics(data());
    expect(otherPlacesOf(base, V, "place-101").map((o) => o.place.key)).toEqual(["place-104"]);
    const kept = placesOf(splitPlace(base, V, "place-101", 1));
    expect(kept).toHaveLength(5);
    expect(kept[4].wording).toBe("line one of verse one\na changed second line");
    const both = splitPlace(base, V, "place-101", 1, true);
    const places = placesOf(both);
    expect(places).toHaveLength(6);
    expect(places.map((p) => p.passageKey)).toEqual(["pas-1", both.passages.at(-1)!.key, "pas-2", "pas-3", "pas-1", both.passages.at(-1)!.key]);
    expect(places[5].wording).toBe("a changed second line");
  });

  it("'split it too' skips a repeat with no more than the cut's lines, so no place gets empty words", () => {
    const base = patchPlace(draftOfLyrics(data()), V, "place-104", { wording: "line one of verse one" });
    const both = splitPlace(base, V, "place-101", 1, true);
    const places = placesOf(both);
    expect(places).toHaveLength(5);
    expect(places.every((p) => p.wording !== "")).toBe(true);
    expect(places.at(-1)).toMatchObject({ key: "place-104", wording: "line one of verse one", passageKey: "pas-1" });
  });

  it("joins two places: one place with both places' words; the second passage goes when nothing else uses it", () => {
    const base = draftOfLyrics(data());
    const joined = joinPlaces(base, V, "place-102", data().passages);
    expect(placesOf(joined).map((p) => p.key)).toEqual(["place-101", "place-102", "place-104"]);
    expect(placesOf(joined)[1].wording).toBe("line one of verse two\nline two of verse two\nline one of the chorus");
    expect(joined.passages.find((p) => p.key === "pas-3")?.removed).toBe(true);
    // Verse 2 has rows: joining it onto verse 1 keeps it.
    const kept = joinPlaces(base, V, "place-101", data().passages);
    expect(kept.passages.find((p) => p.key === "pas-2")?.removed).toBe(false);
  });
});

describe("passages in the draft", () => {
  it("a passage that a row uses cannot be deleted: the save's words, each row once", () => {
    const base = draftOfLyrics(data());
    const verse2 = base.passages.find((p) => p.key === "pas-2")!;
    expect(passageDeleteRefusal(base, verse2, data().passages)).toBe('Passage "verse 2" cannot be deleted. 1 row uses it:');
  });

  it("a passage still at a place waits; off every place, it is deleted with its parts", () => {
    const base = draftOfLyrics(data());
    const chorus = base.passages.find((p) => p.key === "pas-3")!;
    expect(passageDeleteRefusal(base, chorus, data().passages)).toBe("It cannot be deleted while it is used by 1 place.");
    const off = removePlace(base, V, "place-103");
    expect(passageDeleteRefusal(off, chorus, data().passages)).toBeNull();
    const doc = removePassage(off, "pas-3");
    expect(lyricsEdits(lyricsChanges(base, doc, labels))).toContainEqual({ op: "delete", type: "Passage", id: 3, rev: 2, withParts: true });
  });

  it("changes a passage's role and description in one update; the proposed label rides with it", () => {
    const base = draftOfLyrics(data());
    const doc = patchPassage(base, "pas-3", { role: "REFRAIN", description: "sung after each verse" });
    expect(lyricsEdits(lyricsChanges(base, doc, labels))).toEqual([{ op: "update", type: "Passage", id: 3, rev: 2, fields: { label: "refrain", role: "REFRAIN", description: "sung after each verse" } }]);
  });

  it("removing a verse's place renumbers the verses after it in one change, listed before anything is renamed", () => {
    const three = data();
    three.versions[0].places = [place(101, 1, 1, "v1"), place(102, 2, 2, "v2"), place(105, 3, 4, "v3")];
    three.passages.push(passage(4, "verse 3", "VERSE"));
    const base = draftOfLyrics(three);
    const doc = removePlace(base, V, "place-101");
    const changes = lyricsChanges(base, doc, labels);
    const relabel = changes.find((c) => c.key === LABELS_CHANGE_KEY)!;
    expect(relabel.title).toBe("Labels: verse 2 to verse 3 become verse 1 to verse 2");
    expect(relabel.edits).toEqual([
      { op: "update", type: "Passage", id: 2, rev: 2, fields: { label: "verse 1" } },
      { op: "update", type: "Passage", id: 4, rev: 2, fields: { label: "verse 2" } },
    ]);
    // The renames run before the place's delete; rows keep pointing at the same passages.
    expect(changes.map((c) => c.key)).toEqual([LABELS_CHANGE_KEY, "place-101"]);
  });

  it("a proposed label that a passage not sung in the standard version still holds is refused; deleting that passage clears it", () => {
    const three = data();
    three.versions[0].places = [place(101, 1, 1, "v1"), place(102, 2, 2, "v2"), place(105, 3, 4, "v3")];
    three.passages.push(passage(4, "verse 3", "VERSE"));
    const base = draftOfLyrics(three);
    const doc = removePlace(base, V, "place-101");
    const clash = lyricsChanges(base, doc, labels).find((c) => c.key === LABELS_CHANGE_KEY)!;
    expect(clash.error).toBe("verse 1 is still the label of a passage not sung in the standard version. Delete that passage or give it another label.");
    expect(changeProblems(lyricsChanges(base, doc, labels))).not.toEqual([]);
    const fixed = lyricsChanges(base, removePassage(doc, "pas-1"), labels);
    expect(fixed.find((c) => c.key === LABELS_CHANGE_KEY)!.error).toBeUndefined();
  });

  it("a new passage's proposed label that a stored passage holds is refused on the passage's own create, with no rename", () => {
    const stored = data();
    stored.passages.push(passage(4, "verse 3", "OTHER"));
    const base = draftOfLyrics(stored);
    const added = addPassage(base, "VERSE");
    const inserted = insertPlace(added.doc, V, "place-104", added.key);
    const changes = lyricsChanges(base, inserted.doc, labels);
    expect(changes.find((c) => c.key === LABELS_CHANGE_KEY)).toBeUndefined();
    expect(changes.find((c) => c.key === added.key)?.error).toBe("verse 3 is still the label of a passage not sung in the standard version. Delete that passage or give it another label.");
    expect(changeProblems(changes)).not.toEqual([]);
  });

  it("the renames list the stored label, and a rename that changes nothing is left out", () => {
    const odd = data();
    odd.passages[1] = passage(2, "verse 2 ", "VERSE", { rows: [row] });
    const base = draftOfLyrics(odd);
    const doc = patchPassage(base, "pas-3", { role: "REFRAIN" });
    const relabel = lyricsChanges(base, doc, labels).find((c) => c.key === LABELS_CHANGE_KEY);
    expect(relabel?.title).toBe("Labels: chorus becomes refrain");
  });

  it("opening the page proposes nothing: a label that differs is left until a role or the order changes", () => {
    const odd = data();
    odd.passages[0] = passage(1, "first verse", "VERSE");
    const base = draftOfLyrics(odd);
    expect(lyricsChanges(base, base, labels)).toEqual([]);
    const doc = patchPassage(base, "pas-3", { role: "REFRAIN" });
    expect(lyricsChanges(base, doc, labels).find((c) => c.key === LABELS_CHANGE_KEY)?.edits).toEqual([{ op: "update", type: "Passage", id: 1, rev: 2, fields: { label: "verse 1" } }]);
  });
});
