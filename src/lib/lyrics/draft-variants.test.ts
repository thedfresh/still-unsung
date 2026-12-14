import { describe, expect, it } from "vitest";
import { addVersion, draftOfLyrics, removeVersion, type LyricsEditData, type StoredPassage, type StoredPlace } from "./draft";
import { changeProblems, lyricsChanges, lyricsEdits } from "./draft-changes";
import { SWAP_REFUSAL } from "@/lib/data/wording/passages";
import { passageDeleteRefusal } from "./draft-places";
import {
  addNewPassageTo,
  addVariantPassage,
  declareVariant,
  patchVariant,
  patchVariantPassage,
  removeVariant,
  removeVariantPassage,
  restoreVariant,
  variantDeleteRefusal,
  variantMoveLock,
  variantsOf,
  variantVersionChoices,
} from "./draft-variants";
import { storedVariant, storedVersion } from "./test-objects";

// HSA-371: the variants of a words version on the lyric page's draft. Invented data only:
// "Test Song", its versions "book words" and "sung words", and "line one of verse two".

const labels = { evidenceKinds: [], referenceKinds: [] };
const BOOK = "ver-20";
const SUNG = "ver-21";

const place = (id: number, position: number, passageId: number): StoredPlace => ({ id, rev: 1, position, passageId, wording: `line one of place ${position}`, startsStanza: true, pageText: "", publicMark: true });
const passage = (id: number, label: string): StoredPassage => ({ id, rev: 1, label, role: "VERSE", description: "", pageText: "", publicMark: true, uses: { rows: [], variants: [], credits: 0 } });
const row = (segmentId: number, date: string) => ({ segmentId, line: `${date} · Test Band · set 1, row 2`, href: `/admin/shows/5#segment-${segmentId}` });

function data(): LyricsEditData {
  return {
    workId: 10,
    workRev: 4,
    title: "Test Song",
    displayVersionId: 20,
    lyricsGroomed: false,
    versions: [storedVersion(20, "book words", { places: [place(101, 1, 1), place(102, 2, 2)] }), storedVersion(21, "sung words"), storedVersion(22, "the tune", { versionOf: "TUNE" })],
    passages: [passage(1, "verse 1"), passage(2, "verse 2"), passage(3, "verse 3")],
    variants: [
      storedVariant(50, 20, "Without verse two", {
        description: "leaves out verse 2",
        passages: [{ id: 60, rev: 3, passageId: 2, change: "LEFT_OUT", wording: "" }],
        usedAt: [row(70, "1979-03-02"), row(71, "1981-11-20")],
        usedAtWords: "used at 2 shows",
      }),
      storedVariant(51, 20, "A new last line", { rev: 2, passages: [{ id: 61, rev: 1, passageId: 1, change: "CHANGED", wording: "line one of verse one, sung another way" }] }),
    ],
    renditions: [],
    panels: {},
    referenceKinds: [],
    evidenceKinds: [],
    recordings: [],
    history: [],
  };
}

describe("variant lines that change passage (HSA-374)", () => {
  /** The data with a third variant whose two stored lines change verse 1 and verse 2. */
  function withTwoLines(): LyricsEditData {
    const d = data();
    const lines = [
      { id: 62, rev: 1, passageId: 1, change: "CHANGED" as const, wording: "line one of verse one, changed" },
      { id: 63, rev: 2, passageId: 2, change: "CHANGED" as const, wording: "line one of verse two, changed" },
    ];
    return { ...d, variants: [...d.variants, storedVariant(52, 20, "Two lines", { passages: lines })] };
  }
  const linesOf = (doc: ReturnType<typeof draftOfLyrics>) => doc.variants.find((v) => v.id === 52)!.passages;

  it("a swap of two stored lines' passages is a problem, not a delete: no line is deleted and made again, so none loses its parts", () => {
    const base = draftOfLyrics(withTwoLines());
    const [a, b] = linesOf(base);
    let doc = patchVariantPassage(base, "var-52", a.key, { passageKey: b.passageKey });
    doc = patchVariantPassage(doc, "var-52", b.key, { passageKey: a.passageKey });
    const changes = lyricsChanges(base, doc, labels);
    expect(changeProblems(changes)).toEqual([expect.stringContaining(SWAP_REFUSAL), expect.stringContaining(SWAP_REFUSAL)]);
    expect(lyricsEdits(changes).some((edit) => edit.op === "delete" || edit.op === "create")).toBe(false);
    // The same moves in steps are updates in place: line B leaves for a free passage first.
    const step = patchVariantPassage(base, "var-52", b.key, { passageKey: "pas-3" });
    expect(changeProblems(lyricsChanges(base, step, labels))).toEqual([]);
  });

  it("a line that moves to the passage another line leaves runs after that line's update", () => {
    const base = draftOfLyrics(withTwoLines());
    const [a, b] = linesOf(base);
    // Line B leaves verse 2 for verse 3; line A takes verse 2.
    let doc = patchVariantPassage(base, "var-52", b.key, { passageKey: "pas-3" });
    doc = patchVariantPassage(doc, "var-52", a.key, { passageKey: b.passageKey });
    expect(lyricsEdits(lyricsChanges(base, doc, labels))).toEqual([
      { op: "update", type: "VariantPassage", id: 63, rev: 2, fields: { passageId: 3 } },
      { op: "update", type: "VariantPassage", id: 62, rev: 1, fields: { passageId: 2 } },
    ]);
  });

  it("a line that takes the passage of a line removed in the same save is one update after the delete", () => {
    const base = draftOfLyrics(withTwoLines());
    const [a, b] = linesOf(base);
    let doc = removeVariantPassage(base, "var-52", b.key);
    doc = patchVariantPassage(doc, "var-52", a.key, { passageKey: b.passageKey });
    expect(lyricsEdits(lyricsChanges(base, doc, labels))).toEqual([
      { op: "delete", type: "VariantPassage", id: 63, rev: 2, withParts: true },
      { op: "update", type: "VariantPassage", id: 62, rev: 1, fields: { passageId: 2 } },
    ]);
  });

  it("+ New passage on a line makes a verse with the label code proposes, which the line can change", () => {
    const base = draftOfLyrics(data());
    const added = addVariantPassage(base, "var-51", "ADDED");
    const doc = addNewPassageTo(added.doc, "var-51", added.key);
    const made = doc.passages.at(-1)!;
    expect(made).toMatchObject({ id: null, label: "verse 4", role: "VERSE" });
    expect(doc.variants.find((v) => v.id === 51)!.passages.at(-1)!.passageKey).toBe(made.key);
    expect(changeProblems(lyricsChanges(base, doc, labels))).toEqual([]);
  });
});

describe("variants in the draft", () => {
  it("reads each variant under its version with its passage lines; the same draft makes no change", () => {
    const doc = draftOfLyrics(data());
    expect(variantsOf(doc, BOOK).map((v) => v.key)).toEqual(["var-50", "var-51"]);
    expect(variantsOf(doc, SUNG)).toEqual([]);
    expect(doc.variants[0].passages).toEqual([{ key: "vpas-60", id: 60, rev: 3, passageKey: "pas-2", change: "LEFT_OUT", wording: "" }]);
    // Only words versions take a variant.
    expect(variantVersionChoices(doc).map((v) => v.key)).toEqual([BOOK, SUNG]);
    expect(lyricsChanges(doc, doc, labels)).toEqual([]);
  });

  it("declares a variant with a changed passage, a left-out passage and an added new passage: the creates run in order, each pointing at the new records", () => {
    const base = draftOfLyrics(data());
    const made = declareVariant(base, BOOK);
    let doc = patchVariant(made.doc, made.key, { name: "Test change", description: "sings verse 2 another way", origin: { id: 9, label: "Test Writer" }, originCertainty: "PROBABLE" });
    const changed = addVariantPassage(doc, made.key);
    doc = patchVariantPassage(changed.doc, made.key, changed.key, { passageKey: "pas-2", wording: "line one of verse two, changed" });
    const left = addVariantPassage(doc, made.key, "LEFT_OUT");
    doc = patchVariantPassage(left.doc, made.key, left.key, { passageKey: "pas-1" });
    const added = addVariantPassage(doc, made.key, "ADDED");
    doc = addNewPassageTo(added.doc, made.key, added.key);
    const newPassage = doc.passages.at(-1)!;
    doc = { ...doc, passages: doc.passages.map((p) => (p.key === newPassage.key ? { ...p, label: "verse 4" } : p)) };

    const changes = lyricsChanges(base, doc, labels);
    expect(changeProblems(changes)).toEqual([]);
    expect(changes.map((c) => c.key)).toEqual([newPassage.key, made.key, changed.key, left.key, added.key]);
    const variant = changes.find((c) => c.key === made.key)!;
    expect(variant.title).toBe("Variant: Test change");
    expect(variant.edits).toEqual([
      { op: "create", type: "Variant", ref: made.key, fields: { versionId: 20, name: "Test change", description: "sings verse 2 another way", originId: 9, originCertainty: "PROBABLE" } },
    ]);
    expect(variant.lines).toContainEqual({ field: "Of the version", before: null, after: "book words" });
    const edits = lyricsEdits(changes).filter((e) => e.type === "VariantPassage");
    expect(edits).toEqual([
      { op: "create", type: "VariantPassage", fields: { variantId: { ref: made.key }, passageId: 2, change: "CHANGED", wording: "line one of verse two, changed" } },
      { op: "create", type: "VariantPassage", fields: { variantId: { ref: made.key }, passageId: 1, change: "LEFT_OUT", wording: null } },
      { op: "create", type: "VariantPassage", fields: { variantId: { ref: made.key }, passageId: { ref: newPassage.key }, change: "ADDED", wording: null } },
    ]);
    expect(changes.find((c) => c.key === added.key)!.needs).toEqual([made.key, newPassage.key]);
  });

  it("refuses a variant with no name, a line with no passage, and one passage named twice", () => {
    const base = draftOfLyrics(data());
    const made = declareVariant(base, BOOK);
    const first = addVariantPassage(made.doc, made.key);
    let doc = patchVariantPassage(first.doc, made.key, first.key, { passageKey: "pas-1" });
    const second = addVariantPassage(doc, made.key);
    doc = patchVariantPassage(second.doc, made.key, second.key, { passageKey: "pas-1" });
    const third = addVariantPassage(doc, made.key);
    expect(changeProblems(lyricsChanges(base, third.doc, labels))).toEqual([
      "Variant: the new variant: Give the variant a name.",
      "Variant the new variant: verse 1: It names verse 1 twice. Keep one line for each passage.",
      "Variant the new variant: a passage: Pick the passage it changes.",
    ]);
  });

  it("edits a stored variant: its facts and its move are one update, a line's words one update, a removed line a delete before any create", () => {
    const base = draftOfLyrics(data());
    let doc = patchVariant(base, "var-51", { name: "A changed last line", versionKey: SUNG, firstKnownFrom: { kind: "band", id: 8, label: "Test Band" } });
    doc = patchVariantPassage(doc, "var-51", "vpas-61", { wording: "line one of verse one, sung a third way" });
    // "Left out" clears the words: a passage left out has none.
    expect(patchVariantPassage(doc, "var-51", "vpas-61", { change: "LEFT_OUT" }).variants[1].passages[0].wording).toBe("");
    doc = removeVariantPassage(doc, "var-50", "vpas-60");
    const back = addVariantPassage(doc, "var-50");
    doc = patchVariantPassage(back.doc, "var-50", back.key, { passageKey: "pas-2" });

    const changes = lyricsChanges(base, doc, labels);
    expect(changeProblems(changes)).toEqual([]);
    expect(changes.find((c) => c.key === "var-51")!.edits).toEqual([{ op: "update", type: "Variant", id: 51, rev: 2, fields: { versionId: 21, name: "A changed last line", firstKnownFromBandId: 8 } }]);
    expect(changes.find((c) => c.key === "var-51")!.lines).toContainEqual({ field: "Of the version", before: "book words", after: "sung words" });
    expect(lyricsEdits(changes).filter((e) => e.type === "VariantPassage")).toEqual([
      { op: "delete", type: "VariantPassage", id: 60, rev: 3, withParts: true },
      { op: "create", type: "VariantPassage", fields: { variantId: 50, passageId: 2, change: "CHANGED", wording: null } },
      { op: "update", type: "VariantPassage", id: 61, rev: 1, fields: { wording: "line one of verse one, sung a third way" } },
    ]);
  });

  it("deletes a stored variant with its parts; Undo of the delete makes no change", () => {
    const base = draftOfLyrics(data());
    const doc = removeVariant(base, "var-51");
    const changes = lyricsChanges(base, doc, labels);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ key: "var-51", kind: "removed", title: "Variant: A new last line", edits: [{ op: "delete", type: "Variant", id: 51, rev: 2, withParts: true }] });
    expect(lyricsChanges(base, restoreVariant(doc, "var-51"), labels)).toEqual([]);
    // A new variant leaves the draft.
    const made = declareVariant(base, BOOK);
    expect(removeVariant(made.doc, made.key).variants).toHaveLength(2);
  });

  it("locks the version and greys out the delete while rows tick the variant, in the save's words; a variant no row ticks moves and goes", () => {
    const stored = data().variants;
    const doc = draftOfLyrics(data());
    expect(variantMoveLock(doc.variants[0], stored)).toBe("It can move to another words version only while no row uses it. 2 rows use it.");
    expect(variantDeleteRefusal(doc.variants[0], stored)).toBe('Variant "Without verse two" cannot be deleted. 2 rows tick it:');
    expect(variantMoveLock(doc.variants[1], stored)).toBeNull();
    expect(variantDeleteRefusal(doc.variants[1], stored)).toBeNull();
    expect(variantMoveLock(declareVariant(doc, BOOK).doc.variants[2], stored)).toBeNull();
  });

  it("a passage a variant of the draft names waits for its delete; a new variant goes with its new version", () => {
    const base = draftOfLyrics(data());
    const verse3 = base.passages[2];
    expect(passageDeleteRefusal(base, verse3, data().passages)).toBeNull();
    const line = addVariantPassage(base, "var-51", "ADDED");
    const doc = patchVariantPassage(line.doc, "var-51", line.key, { passageKey: verse3.key });
    expect(passageDeleteRefusal(doc, verse3, data().passages)).toBe("It cannot be deleted while it is used by 1 variant.");

    const version = addVersion(base, "WORDS");
    const made = declareVariant(version.doc, version.key);
    expect(removeVersion(made.doc, version.key).variants.map((v) => v.key)).toEqual(["var-50", "var-51"]);
  });
});
