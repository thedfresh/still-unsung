import { describe, expect, it } from "vitest";
import type { PromoteSource } from "./promote";
import { editWords, planOf, promoteInputOf, setAllRows, setRendition, setRow, startChoices, tickCounts } from "./promote-flow";

// HSA-376: the lyric page's promote flow. Invented work "Test Song": version 100 sings verse 1,
// verse 2 and verse 3. Variant 1 changes verse 1, variant 2 changes verse 2, variant 3 gives
// verse 2 other words, variant 4 is another variant of the version.

const [V1, V2, V3] = [11, 12, 13];
const tick = (id: number, variantId: number) => ({ id, rev: 1, variantId });

const source = (): PromoteSource => ({
  workId: 50,
  workRev: 2,
  versionId: 100,
  places: [
    { passageId: V1, wording: "line one of verse one", startsStanza: true },
    { passageId: V2, wording: "line one of verse two", startsStanza: true },
    { passageId: V3, wording: "line one of verse three", startsStanza: true },
  ],
  variants: [
    { id: 1, name: "First change", passages: [{ passageId: V1, change: "CHANGED", wording: "a new line for verse one" }] },
    { id: 2, name: "Second change", passages: [{ passageId: V2, change: "CHANGED", wording: "a new line for verse two" }] },
    { id: 3, name: "Other change", passages: [{ passageId: V2, change: "CHANGED", wording: "another line for verse two" }] },
    { id: 4, name: "Unticked change", passages: [{ passageId: V3, change: "CHANGED", wording: "a new line for verse three" }] },
  ],
  rows: [
    { segmentId: 7, rev: 1, ticks: [tick(70, 1), tick(71, 2)] },
    { segmentId: 8, rev: 1, ticks: [tick(80, 1)] },
    { segmentId: 9, rev: 1, ticks: [tick(90, 1), tick(91, 2), tick(92, 4)] },
  ],
});

describe("the promote flow's input", () => {
  it("sends the same fields as the agent's promote_variants: name, recordings with their place, the standard only when asked, and only the moved rows", () => {
    let choices = startChoices([1, 2], [{ recordingId: 5, place: "set 1, row 2", label: "1981-03-14 · Test Band · set 1, row 2" }]);
    choices = { ...choices, name: "Later words" };
    // The rows reviewed go with the input: the builder refuses when its plan has others.
    const reviewed = { full: [7], partial: [8, 9] };
    expect(promoteInputOf(source(), choices)).toEqual({ variantIds: [1, 2], version: { name: "Later words", recordings: [{ recordingId: 5, place: "set 1, row 2" }] }, reviewed });

    // Row 8 misses variant 2: a move needs a rendition at verse 2. Row 9 stays (no choice sent).
    choices = setRendition(setRow({ ...choices, standard: true }, 8, true), 8, V2, "sang the old verse two");
    choices = setRow(choices, 9, false);
    expect(promoteInputOf(source(), choices)).toEqual({
      variantIds: [1, 2],
      version: { name: "Later words", recordings: [{ recordingId: 5, place: "set 1, row 2" }], standard: true },
      reviewed,
      choices: { "8": { move: true, renditions: [{ passageId: V2, description: "sang the old verse two" }] } },
    });
  });

  it("a moved row with no description still sends its rendition, so the builder refuses it in its own words", () => {
    const choices = setAllRows(planOf(source(), { ...startChoices([1, 2], []), name: "Later words" }), { ...startChoices([1, 2], []), name: "Later words" }, true);
    expect(promoteInputOf(source(), choices).choices).toEqual({
      "8": { move: true, renditions: [{ passageId: V2, description: "" }] },
      "9": { move: true, renditions: [] },
    });
  });

  it("marks a hand edit, and clears it when the words go back to what the plan gives", () => {
    const start = startChoices([1], []);
    const edited = editWords(source(), start, V3, "an edited line of verse three");
    expect(edited.words).toEqual({ [V3]: "an edited line of verse three" });
    expect(planOf(source(), edited).places[2]).toMatchObject({ wording: "an edited line of verse three", edited: true });
    expect(editWords(source(), edited, V3, "line one of verse three").words).toEqual({});
    // A changed passage keeps its variant's words as the plan's own.
    expect(editWords(source(), start, V1, "a new line for verse one").words).toEqual({});
  });

  it("a passage two variants word differently keeps any text given, the old words too: it needs one", () => {
    const start = startChoices([2, 3], []);
    expect(planOf(source(), start).clashes).toEqual([{ passageId: V2, variantIds: [2, 3] }]);
    const chosen = editWords(source(), start, V2, "line one of verse two");
    expect(chosen.words).toEqual({ [V2]: "line one of verse two" });
    expect(planOf(source(), chosen).clashes).toEqual([]);
  });
});

describe("tickCounts", () => {
  it("counts the rows that tick every ticked variant and no other, and the rows that tick only some, with the planner's rule", () => {
    const usedAt = (...ids: number[]) => ids.map((segmentId) => ({ segmentId }));
    const variants = [
      { id: 1, usedAt: usedAt(7, 8, 9) },
      { id: 2, usedAt: usedAt(7, 9) },
      { id: 4, usedAt: usedAt(9) },
    ];
    expect(tickCounts(variants, [1, 2])).toEqual({ full: 1, partial: 2 });
    expect(tickCounts(variants, [1])).toEqual({ full: 1, partial: 2 });
    expect(tickCounts(variants, [1, 2, 4])).toEqual({ full: 1, partial: 2 });
    expect(tickCounts(variants, [])).toEqual({ full: 0, partial: 0 });
  });
});
