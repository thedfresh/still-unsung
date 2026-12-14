import type { Change } from "@/lib/changes/draft-change";
import { describe, expect, it } from "vitest";
import { draftOfLyrics, type LyricsDoc, type LyricsEditData } from "@/lib/lyrics/draft";
import { declareVariant, patchVariant, removeVariant } from "@/lib/lyrics/draft-variants";
import { storedVariant, storedVersion } from "@/lib/lyrics/test-objects";
import { draftOfData, editsOf, toggleChange, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { tickVariant } from "@/lib/shows/draft-lyrics";
import { editSegment, editShowData } from "@/lib/shows/test-objects";
import { chosenJoinedEdits, draftVariantsOf, joinedChanges, joinedKey, joinedLyricsHref, showChangeBlocks, lyricsPartOf, rebaseLyricParts, resetKeepingLyricParts, rowPlaceWords, showRowHref, withLyricsPart } from "./joined";
import { LYRIC_RECORD_GONE } from "@/lib/data/wording/joined";

// HSA-373: one draft for a show and the lyric page opened from its row. Invented data only: the
// work 4 "Song", its words version "book words" and the variant "Test change".

const SEG = "seg-30";
const WORK = 4;

function lyricsData(): LyricsEditData {
  return {
    workId: WORK,
    workRev: 2,
    title: "Song",
    displayVersionId: 20,
    lyricsGroomed: false,
    versions: [storedVersion(20, "book words")],
    passages: [],
    variants: [storedVariant(50, 20, "Test change")],
    renditions: [],
    panels: {},
    referenceKinds: [],
    evidenceKinds: [],
    recordings: [],
    history: [],
  };
}

/** The show: one set with one row of the work, which takes its words from "book words" and ticks "Test change". */
const show = () =>
  draftOfData(
    editShowData({
      status: "TOOK_PLACE",
      sets: [
        {
          id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [],
          segments: [editSegment({ details: { ...editSegment().details, wordsVersion: { id: 20, label: "book words" } }, variantTicks: [{ id: 60, rev: 1, variant: { id: 50, label: "Test change" } }] })],
        },
      ],
    }),
  );

/** The show's draft with the lyric page's working copy changed by `change`. */
function withLyrics(doc: DraftDoc, change: (lyrics: LyricsDoc) => LyricsDoc): DraftDoc {
  const base = lyricsPartOf(doc, WORK)?.base ?? draftOfLyrics(lyricsData());
  const now = lyricsPartOf(doc, WORK)?.work ?? base;
  return withLyricsPart(doc, WORK, { title: "Song", base, work: change(now), evidenceKinds: [] });
}

const changesOf = (base: DraftDoc, work: DraftDoc) => joinedChanges(work, buildChanges(base, work, [{ id: 1, label: "Set" }]), []);

/** Declare "Test change two" on "book words", then tick it on the row. */
function declareAndTick(base: DraftDoc): DraftDoc {
  const declared = withLyrics(base, (doc) => {
    const made = declareVariant(doc, "ver-20");
    return patchVariant(made.doc, made.key, { name: "Test change two" });
  });
  const [variant] = draftVariantsOf(declared, WORK, 20);
  return tickVariant(declared, SEG, { id: 0, label: variant.label }, true, variant.ref);
}

describe("one draft for the show and its lyric page", () => {
  it("lists a variant declared on the lyric page for the row's words version, under its joined ref", () => {
    const doc = declareAndTick(show());
    expect(draftVariantsOf(doc, WORK, 20)).toEqual([{ ref: "lyrics4:var-new1", label: "Test change two" }]);
    // Another version, another work, or a work with no lyric part: none.
    expect(draftVariantsOf(doc, WORK, 21)).toEqual([]);
    expect(draftVariantsOf(doc, 5, 20)).toEqual([]);
    expect(draftVariantsOf(show(), WORK, 20)).toEqual([]);
  });

  it("puts the new variant before the row's tick that names it, in one list of edits with refs", () => {
    const base = show();
    const work = declareAndTick(base);
    const changes = changesOf(base, work);
    // The show's draft and the lyric part count their new records apart: the joined prefix keeps them apart.
    expect(changes.map((c) => c.key)).toEqual(["lyrics4:var-new1", "tick-new1"]);
    expect(changes[0].title).toBe("Lyrics of Song: Variant: Test change two");
    expect(changes[1].needs).toContain("lyrics4:var-new1");
    expect(editsOf(changes, new Set(changes.map((c) => c.key)))).toEqual([
      { op: "create", type: "Variant", ref: "lyrics4:var-new1", fields: { versionId: 20, name: "Test change two" } },
      { op: "create", type: "SegmentVariant", ref: "tick-new1", fields: { segmentId: 30, variantId: { ref: "lyrics4:var-new1" } } },
    ]);
    // Unticking the variant in the review unticks the row's tick too.
    expect([...toggleChange(changes, new Set(changes.map((c) => c.key)), "lyrics4:var-new1", false)]).toEqual([]);
  });

  it("puts a lyric delete after the show's changes, so the row lets go of the variant first", () => {
    const base = show();
    const work = withLyrics(tickVariant(base, SEG, { id: 50, label: "Test change" }, false), (doc) => removeVariant(doc, "var-50"));
    const changes = changesOf(base, work);
    expect(changes.map((c) => c.key)).toEqual(["tick-60", "lyrics4:var-50"]);
    expect(changes.flatMap((c) => c.edits).map((e) => `${e.op} ${e.type}`)).toEqual(["delete SegmentVariant", "delete Variant"]);
  });

  it("makes the changes of one work's lyric part tick and untick together", () => {
    const base = show();
    const work = withLyrics(base, (doc) => {
      const one = declareVariant(doc, "ver-20");
      const two = declareVariant(patchVariant(one.doc, one.key, { name: "Test one" }), "ver-20");
      return patchVariant(two.doc, two.key, { name: "Test two" });
    });
    const changes = changesOf(base, work);
    expect(changes.map((c) => c.key)).toEqual(["lyrics4:var-new1", "lyrics4:var-new2"]);
    expect([...toggleChange(changes, new Set(changes.map((c) => c.key)), "lyrics4:var-new2", false)]).toEqual([]);
    expect([...toggleChange(changes, new Set(), "lyrics4:var-new1", true)].sort()).toEqual(["lyrics4:var-new1", "lyrics4:var-new2"]);
  });

  it("marks a tick whose declared variant left the lyric page's draft", () => {
    const base = show();
    const ticked = declareAndTick(base);
    const gone = withLyrics(ticked, (doc) => removeVariant(doc, "var-new1"));
    const changes = changesOf(base, gone);
    expect(changes.map((c) => [c.key, c.error])).toEqual([["tick-new1", LYRIC_RECORD_GONE]]);
  });

  it("a lyric part with no change makes no change, and leaves no part when taken out", () => {
    const base = show();
    expect(changesOf(base, withLyrics(base, (doc) => doc))).toEqual([]);
    expect(withLyricsPart(withLyrics(base, (doc) => doc), WORK, null)).toEqual(base);
  });

  it("after a save, a part whose changes saved goes and an unsaved part stays; a saved variant whose tick did not save loses only that tick", () => {
    const base = show();
    const work = declareAndTick(base);
    const changes = changesOf(base, work);
    const stored = { base, work: base };
    expect(rebaseLyricParts(stored, work, changes, new Set(changes.map((c) => c.key)))).toEqual(stored);
    expect(rebaseLyricParts(stored, work, changes, new Set())).toEqual({ base, work: withLyricsPart(base, WORK, lyricsPartOf(work, WORK)!) });
    expect(rebaseLyricParts(null, work, changes, new Set())).toBeNull();
  });

  it("keeps the rest of the draft when a variant saved without the row's tick: only that tick goes", () => {
    const base = show();
    const work = { ...declareAndTick(base), show: { ...base.show, note: "kept" } } as DraftDoc;
    const changes = changesOf(base, work);
    const next = rebaseLyricParts({ base, work }, work, changes, new Set(["lyrics4:var-new1"]))!;
    expect(next).not.toBeNull();
    expect(next.work.sets[0].segments[0].lyrics?.ticks.some((t) => t.variantRef)).toBe(false);
    expect(next.work.show).toEqual(work.show);
    expect(lyricsPartOf(next.work, WORK)).toBeUndefined();
  });

  it("refuses a selection of a new variant without the row's tick that names it", () => {
    const base = show();
    const work = declareAndTick(base);
    const changes = changesOf(base, work);
    const choice = { kind: "own" } as const;
    const sent = chosenJoinedEdits(changes, new Set(["lyrics4:var-new1"]), choice);
    expect(sent).toEqual({ error: expect.stringContaining("Tick the row's variant too") });
    expect(chosenJoinedEdits(changes, new Set(changes.map((c) => c.key)), choice)).not.toEqual({ error: expect.stringContaining("Tick the row's variant too") });
  });

  it("when the show's rebase resets, the lyric parts of works that did not save stay", () => {
    const base = show();
    const work = declareAndTick(base);
    const changes = changesOf(base, work);
    const stored = show();
    const none = resetKeepingLyricParts(stored, work, changes, new Set(["tick-new1"]));
    expect(none.base).toEqual(stored);
    expect(lyricsPartOf(none.work, WORK)).toEqual(lyricsPartOf(work, WORK));
    const all = resetKeepingLyricParts(stored, work, changes, new Set(changes.map((c) => c.key)));
    expect(all).toEqual({ base: stored, work: stored });
  });

  it("names where the row is, and the addresses between the row and the lyric page", () => {
    const doc = show();
    expect(rowPlaceWords(doc, SEG)).toBe("set 1, row 1");
    expect(rowPlaceWords(doc, "seg-99")).toBeNull();
    expect(joinedLyricsHref(1, SEG, WORK)).toBe("/admin/works/4/lyrics?show=1&row=seg-30");
    expect(joinedLyricsHref(1, SEG, WORK, { versionId: 20 })).toBe("/admin/works/4/lyrics?show=1&row=seg-30&declare=1&version=20");
    expect(showRowHref(1, SEG)).toBe("/admin/shows/1?row=seg-30");
    expect(joinedKey(WORK, "work")).toBe("lyrics4:work");
  });

  it("tells a show change with a problem from a lyric change with one", () => {
    const change = (key: string, error?: string) => ({ key, title: key, kind: "changed", lines: [], edits: [], needs: [], ...(error ? { error } : {}) }) as unknown as Change;
    expect(showChangeBlocks([change("tick-new1", "No."), change("lyrics12:var-new3")])).toBe(true);
    expect(showChangeBlocks([change("lyrics12:var-new3", "No.")])).toBe(false);
    expect(showChangeBlocks([])).toBe(false);
  });
});
