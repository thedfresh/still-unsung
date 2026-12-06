import { describe, expect, it } from "vitest";
import { planPromotion, promotionEdits, promotionProblems, PROMOTED_VERSION_REF, type PromoteSource, type RowChoice } from "./promote";

// Invented work "Test Song": version 100 has four places (verse 1, chorus, verse 2, chorus) and
// three variants. Variant 1 changes verse 1; variant 2 changes verse 2; variant 3 leaves out the
// chorus. Variant 4 is another variant of the same version that the promotion does not take.

const V1 = 11;
const CHORUS = 12;
const V2 = 13;
const BRIDGE = 14;

const source = (rows: PromoteSource["rows"] = []): PromoteSource => ({
  workId: 50,
  workRev: 3,
  versionId: 100,
  places: [
    { passageId: V1, wording: "line one of verse one", startsStanza: true },
    { passageId: CHORUS, wording: "line one of the chorus", startsStanza: true },
    { passageId: V2, wording: "line one of verse two", startsStanza: true },
    { passageId: CHORUS, wording: "line one of the chorus", startsStanza: false },
  ],
  variants: [
    { id: 1, name: "First change", passages: [{ passageId: V1, change: "CHANGED", wording: "a new line for verse one" }] },
    { id: 2, name: "Second change", passages: [{ passageId: V2, change: "CHANGED", wording: "a new line for verse two" }] },
    { id: 3, name: "No chorus", passages: [{ passageId: CHORUS, change: "LEFT_OUT", wording: null }] },
    { id: 4, name: "Other change", passages: [{ passageId: V2, change: "CHANGED", wording: "another line for verse two" }] },
    { id: 5, name: "Added bridge", passages: [{ passageId: BRIDGE, change: "ADDED", wording: "a bridge line" }] },
    { id: 6, name: "Bridge without words", passages: [{ passageId: 15, change: "ADDED", wording: null }] },
  ],
  rows,
});

const tick = (id: number, variantId: number) => ({ id, rev: 1, variantId });
const names = { passage: (id: number) => `label ${id}`, variant: (id: number) => `name ${id}`, row: (id: number) => `line ${id}` };
const none = new Map<number, string>();

describe("planPromotion", () => {
  it("moves a full row: it ticks every promoted variant and no other", () => {
    const plan = planPromotion(source([{ segmentId: 7, rev: 3, ticks: [tick(70, 1), tick(71, 2)] }]), [1, 2]);
    expect(plan.full).toEqual([expect.objectContaining({ segmentId: 7, kind: "full", promotedTicks: [tick(70, 1), tick(71, 2)], lost: [], renditionPassages: [] })]);
    expect(plan.partial).toEqual([]);
    const edits = promotionEdits(source(), plan, { name: "Later words" }, new Map());
    // The ticks go, and the row points at the new version.
    expect(edits.filter((e) => e.type === "SegmentVariant" || e.type === "Segment")).toEqual([
      { op: "delete", type: "SegmentVariant", id: 70, rev: 1 },
      { op: "delete", type: "SegmentVariant", id: 71, rev: 1 },
      { op: "update", type: "Segment", id: 7, rev: 3, fields: { wordsVersionId: { ref: PROMOTED_VERSION_REF } } },
    ]);
  });

  it("fills the new version from the old one, with each variant's words at its passage, based on the old version, from his performances", () => {
    const plan = planPromotion(source(), [1, 2]);
    expect(plan.places.map((p) => [p.passageId, p.wording, p.startsStanza, p.changedBy])).toEqual([
      [V1, "a new line for verse one", true, [1]],
      [CHORUS, "line one of the chorus", true, []],
      [V2, "a new line for verse two", true, [2]],
      [CHORUS, "line one of the chorus", false, []],
    ]);
    const edits = promotionEdits(source(), plan, { name: " Later words ", recordings: [{ recordingId: 9, place: "set 1, row 2" }] }, new Map());
    expect(edits.slice(0, 3)).toEqual([
      { op: "create", type: "Version", ref: PROMOTED_VERSION_REF, fields: { workId: 50, name: "Later words", versionOf: "WORDS", wordsFrom: "PERFORMANCES" } },
      { op: "create", type: "VersionBasis", fields: { versionId: { ref: PROMOTED_VERSION_REF }, basedOnId: 100 } },
      { op: "create", type: "VersionPassage", fields: { versionId: { ref: PROMOTED_VERSION_REF }, position: 1, passageId: V1, wording: "a new line for verse one", startsStanza: true } },
    ]);
    expect(edits).toContainEqual({ op: "create", type: "Citation", fields: { entityId: { ref: PROMOTED_VERSION_REF }, aspect: "VERSION_WORDING", recordingId: 9, place: "set 1, row 2" } });
    // Nothing touches the old version, its variants or the work's standard version.
    expect(edits.some((e) => e.type === "Work" || e.type === "Variant" || (e.type === "Version" && e.op !== "create"))).toBe(false);
  });

  it("makes the new version the standard only when asked, right after the version is made (HSA-376)", () => {
    const plan = planPromotion(source(), [1]);
    const edits = promotionEdits(source(), plan, { name: "Later words", standard: true }, new Map());
    expect(edits[2]).toEqual({ op: "update", type: "Work", id: 50, rev: 3, fields: { displayVersionId: { ref: PROMOTED_VERSION_REF } } });
    expect(promotionEdits(source(), plan, { name: "Later words", standard: false }, new Map()).some((e) => e.type === "Work")).toBe(false);
  });

  it("lists a row that misses a tick as partial, with the passage that needs a rendition, and leaves it by default", () => {
    const rows = [{ segmentId: 8, rev: 1, ticks: [tick(80, 1)] }];
    const plan = planPromotion(source(rows), [1, 2]);
    expect(plan.partial).toEqual([expect.objectContaining({ segmentId: 8, kind: "partial", missing: [2], lost: [], renditionPassages: [V2] })]);
    expect(promotionEdits(source(rows), plan, { name: "Later words" }, new Map()).some((e) => e.type === "Segment")).toBe(false);
    // "Move it" needs the rendition, and then moves the row with it.
    const bare: RowChoice = { move: true, renditions: [] };
    expect(promotionProblems(source(rows), plan, { variantIds: [1, 2], version: { name: "Later words" }, words: none, choices: new Map([[8, bare]]) }, names)).toEqual([
      "The row line 8 moves only with a rendition for each passage where he sang the old version's words. Describe Passage \"label 13\".",
    ]);
    const move: RowChoice = { move: true, renditions: [{ passageId: V2, description: " sang the old verse two " }] };
    expect(promotionProblems(source(rows), plan, { variantIds: [1, 2], version: { name: "Later words" }, words: none, choices: new Map([[8, move]]) }, names)).toEqual([]);
    const edits = promotionEdits(source(rows), plan, { name: "Later words" }, new Map([[8, move]]));
    expect(edits.slice(-3)).toEqual([
      { op: "delete", type: "SegmentVariant", id: 80, rev: 1 },
      { op: "update", type: "Segment", id: 8, rev: 1, fields: { wordsVersionId: { ref: PROMOTED_VERSION_REF } } },
      { op: "create", type: "Rendition", fields: { segmentId: 8, passageId: V2, description: "sang the old verse two" } },
    ]);
  });

  it("needs no rendition for a passage a missing variant adds: the old version has no words there", () => {
    const rows = [{ segmentId: 8, rev: 1, ticks: [tick(80, 1)] }];
    const plan = planPromotion(source(rows), [1, 5]);
    expect(plan.partial).toEqual([expect.objectContaining({ segmentId: 8, missing: [5], renditionPassages: [] })]);
    const move: RowChoice = { move: true, renditions: [] };
    expect(promotionProblems(source(rows), plan, { variantIds: [1, 5], version: { name: "Later words" }, words: none, choices: new Map([[8, move]]) }, names)).toEqual([]);
  });

  it("places a passage a variant adds at the end of the new version", () => {
    const plan = planPromotion(source(), [1, 5]);
    expect(plan.places.map((p) => [p.passageId, p.wording, p.startsStanza])).toEqual([
      [V1, "a new line for verse one", true],
      [CHORUS, "line one of the chorus", true],
      [V2, "line one of verse two", true],
      [CHORUS, "line one of the chorus", false],
      [BRIDGE, "a bridge line", true],
    ]);
  });

  it("gives a place no words when a variant names a passage with no words", () => {
    const plan = planPromotion(source(), [6]);
    expect(plan.places.at(-1)).toMatchObject({ passageId: 15, wording: null });
    expect(plan.clashes).toEqual([]);
  });

  it("lists a row with an extra tick as partial; a move needs no rendition but loses that tick", () => {
    const rows = [{ segmentId: 9, rev: 2, ticks: [tick(90, 1), tick(91, 4)] }];
    const plan = planPromotion(source(rows), [1]);
    expect(plan.partial).toEqual([expect.objectContaining({ segmentId: 9, missing: [], lost: [tick(91, 4)], renditionPassages: [] })]);
    const move: RowChoice = { move: true, renditions: [] };
    const edits = promotionEdits(source(rows), plan, { name: "Later words" }, new Map([[9, move]]));
    expect(edits.filter((e) => e.type === "SegmentVariant").map((e) => e.id)).toEqual([90, 91]);
  });

  it("gives a passage a variant leaves out no place, at each of its places", () => {
    const plan = planPromotion(source(), [3]);
    expect(plan.leftOut).toEqual([CHORUS]);
    expect(plan.places.map((p) => p.passageId)).toEqual([V1, V2]);
    const edits = promotionEdits(source(), plan, { name: "No chorus" }, new Map());
    expect(edits.filter((e) => e.type === "VersionPassage").map((e) => e.fields?.position)).toEqual([1, 2]);
  });

  it("needs a choice when two variants give one passage different words, and takes the words given", () => {
    const plan = planPromotion(source(), [2, 4]);
    expect(plan.clashes).toEqual([{ passageId: V2, variantIds: [2, 4] }]);
    expect(promotionProblems(source(), plan, { variantIds: [2, 4], version: { name: "Later words" }, words: none, choices: new Map() }, names)).toEqual([
      'Variant "name 2" and Variant "name 4" give Passage "label 13" different words. Choose its words for the new version in words.',
    ]);
    const words = new Map([[V2, "the chosen line"]]);
    const chosen = planPromotion(source(), [2, 4], words);
    expect(chosen.clashes).toEqual([]);
    expect(chosen.places.find((p) => p.passageId === V2)).toMatchObject({ wording: "the chosen line", edited: true, changedBy: [2, 4] });
  });

  it("keeps the promoted variants on the old version, and names those no row ticks after the save", () => {
    const rows = [
      { segmentId: 7, rev: 1, ticks: [tick(70, 1), tick(71, 2)] },
      { segmentId: 8, rev: 1, ticks: [tick(80, 1)] },
    ];
    const plan = planPromotion(source(rows), [1, 2]);
    // Row 8 stays, so variant 1 is still ticked; variant 2 is ticked by no row.
    expect(plan.unused).toEqual([2]);
    expect(promotionEdits(source(rows), plan, { name: "Later words" }, new Map()).some((e) => e.type === "Variant")).toBe(false);
  });

  it("refuses a choice for a row that has none to make, and a rendition for a passage it does not need", () => {
    const rows = [
      { segmentId: 7, rev: 1, ticks: [tick(70, 1), tick(71, 2)] },
      { segmentId: 8, rev: 1, ticks: [tick(80, 1)] },
    ];
    const plan = planPromotion(source(rows), [1, 2]);
    const choices = new Map<number, RowChoice>([
      [7, "leave"],
      [8, { move: true, renditions: [{ passageId: V2, description: "old verse two" }, { passageId: V1, description: "x" }] }],
    ]);
    expect(promotionProblems(source(rows), plan, { variantIds: [1, 2], version: { name: " " }, words: none, choices }, names)).toEqual([
      "Give the new version a name.",
      "The row line 7 ticks every promoted variant and no other, so it moves with no choice.",
      "The row line 8: Passage \"label 11\" needs no rendition. He sang the new version's words there, or the old version has no words there.",
    ]);
  });
});

describe("promotionProblems: words, names and reviewed rows (HSA-376)", () => {
  const rows = [{ segmentId: 7, rev: 3, ticks: [tick(70, 1), tick(71, 2)] }];
  const problems = (over: {
    name?: string;
    words?: Map<number, string>;
    reviewed?: { full: number[]; partial: number[] };
    taken?: string[];
  }) => {
    const src = { ...source(rows), versionNames: over.taken };
    const words = over.words ?? none;
    return promotionProblems(
      src,
      planPromotion(src, [1, 2], words),
      {
        variantIds: [1, 2],
        version: { name: over.name ?? "Later words" },
        words,
        choices: new Map(),
        reviewed: over.reviewed,
      },
      names,
    );
  };

  it("refuses empty words for a passage, as a cleared clash text would leave it", () => {
    expect(problems({ words: new Map([[V1, "  "]]) })).toEqual([
      expect.stringContaining("label 11"),
    ]);
    expect(problems({ words: new Map([[V1, "one line"]]) })).toEqual([]);
  });

  it("refuses a name that the work's versions already have, in any case", () => {
    expect(problems({ taken: ["Book text", "later WORDS"] })).toEqual([
      'The work already has a version named "Later words". Give the new version another name.',
    ]);
    expect(problems({ taken: ["Book text"] })).toEqual([]);
  });

  it("refuses when the plan has other rows than the rows reviewed", () => {
    expect(problems({ reviewed: { full: [7], partial: [] } })).toEqual([]);
    expect(problems({ reviewed: { full: [7, 8], partial: [] } })).toEqual([
      "The rows changed since the review; look again.",
    ]);
    expect(problems({ reviewed: { full: [], partial: [7] } })).toEqual([
      "The rows changed since the review; look again.",
    ]);
  });
});
