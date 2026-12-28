import { describe, expect, it } from "vitest";
import { draftOfData, staleSince, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { openKeptShowDraft } from "./draft-kept";
import { rebaseAfterSave } from "./draft-rebase";
import { patchRecording } from "./draft-recordings";
import { isEmptyTapeWant, setTapeWant, tapeWantOf } from "./draft-tape-want";
import type { EditTapeWant, ShowEditData } from "./edit-types";
import { editShowData } from "./test-objects";

// HSA-628: the show's entry for "Tapes we're looking for" in the show editor's draft. Invented
// data only: show 1, entry 70.

const entry = (over: Partial<EditTapeWant> = {}): EditTapeWant => ({ id: 70, rev: 2, choice: "NEVER", reason: "Invented reason", note: null, tapeKnown: false, ...over });
const show = (over: Partial<ShowEditData> = {}): ShowEditData => editShowData({ status: "TOOK_PLACE", ...over });
const build = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, []);

describe("the tapes page entry in the show draft", () => {
  it("opens a show with no entry as Automatic with no reason and no note, and changes nothing", () => {
    const doc = draftOfData(show());
    expect(doc.tapeWants).toEqual([]);
    expect(tapeWantOf(doc)).toEqual({ choice: "AUTOMATIC", reason: "", note: "", tapeKnown: false });
    expect(build(doc, doc)).toEqual([]);
  });

  it("creates the entry with its choice, reason and note in one change", () => {
    const base = draftOfData(show());
    const work = setTapeWant(setTapeWant(base, { choice: "ALWAYS", reason: " Partial tape known " }), { note: "Ask the taper." });
    expect(work.tapeWants).toHaveLength(1);
    const changes = build(base, work);
    expect(changes).toEqual([
      expect.objectContaining({
        key: "tape-new1",
        kind: "new",
        title: "Tapes we're looking for",
        edits: [{ op: "create", type: "ShowTapeWant", fields: { showId: 1, choice: "ALWAYS", reason: "Partial tape known", note: "Ask the taper.", tapeKnown: false } }],
      }),
    ]);
    expect(changes[0].lines).toEqual([
      { field: "Tapes page", before: null, after: "Always list it" },
      { field: "Reason (private)", before: null, after: "Partial tape known" },
      { field: "Note on the tapes page", before: null, after: "Ask the taper." },
    ]);
  });

  it("saves nothing for a new entry that is Automatic with no note, a reason typed before too", () => {
    const base = draftOfData(show());
    const work = setTapeWant(setTapeWant(base, { choice: "NEVER", reason: "Typed" }), { choice: "AUTOMATIC" });
    expect(isEmptyTapeWant(tapeWantOf(work))).toBe(true);
    expect(build(base, work)).toEqual([]);
  });

  it("stores Automatic with a note, and drops the reason: the editor hides it for Automatic", () => {
    const base = draftOfData(show());
    const work = setTapeWant(base, { choice: "AUTOMATIC", reason: "Hidden", note: "A public note." });
    expect(build(base, work)[0].edits).toEqual([{ op: "create", type: "ShowTapeWant", fields: { showId: 1, choice: "AUTOMATIC", reason: null, note: "A public note.", tapeKnown: false } }]);
  });

  it("stores a new entry that is only marked \"A tape is known to exist\", Automatic with no note (HSA-646)", () => {
    const base = draftOfData(show());
    const work = setTapeWant(base, { tapeKnown: true });
    expect(isEmptyTapeWant(tapeWantOf(work))).toBe(false);
    const changes = build(base, work);
    expect(changes[0].edits).toEqual([{ op: "create", type: "ShowTapeWant", fields: { showId: 1, choice: "AUTOMATIC", reason: null, note: null, tapeKnown: true } }]);
    expect(changes[0].lines).toEqual([
      { field: "Tapes page", before: null, after: "Automatic" },
      { field: "A tape is known to exist", before: null, after: "yes" },
    ]);
  });

  it("updates the mark alone on a stored entry, and deletes an entry whose mark is cleared when nothing else is left (HSA-646)", () => {
    const base = draftOfData(show({ tapeWant: entry() }));
    expect(build(base, setTapeWant(base, { tapeKnown: true }))).toEqual([
      expect.objectContaining({ kind: "changed", edits: [{ op: "update", type: "ShowTapeWant", id: 70, rev: 2, fields: { tapeKnown: true } }], lines: [{ field: "A tape is known to exist", before: null, after: "yes" }] }),
    ]);
    const marked = draftOfData(show({ tapeWant: entry({ choice: "AUTOMATIC", reason: null, tapeKnown: true }) }));
    expect(tapeWantOf(marked).tapeKnown).toBe(true);
    expect(build(marked, setTapeWant(marked, { tapeKnown: false }))).toEqual([expect.objectContaining({ kind: "removed", edits: [{ op: "delete", type: "ShowTapeWant", id: 70, rev: 2 }] })]);
  });

  it("reads an entry kept in a draft before the mark existed as not marked (HSA-646)", () => {
    const base = draftOfData(show({ tapeWant: entry() }));
    const old: DraftDoc = { ...base, tapeWants: base.tapeWants!.map((t) => ({ ...t, tapeKnown: undefined }) as never) };
    expect(tapeWantOf(old).tapeKnown).toBe(false);
    expect(build(old, old)).toEqual([]);
  });

  it("updates only the columns of the stored entry that differ, with the version it read", () => {
    const base = draftOfData(show({ tapeWant: entry() }));
    expect(tapeWantOf(base)).toEqual(expect.objectContaining({ choice: "NEVER", reason: "Invented reason", note: "" }));
    const work = setTapeWant(base, { choice: "ALWAYS" });
    expect(build(base, work)).toEqual([
      expect.objectContaining({ key: "tape-70", kind: "changed", edits: [{ op: "update", type: "ShowTapeWant", id: 70, rev: 2, fields: { choice: "ALWAYS" } }], lines: [{ field: "Tapes page", before: "Never list it", after: "Always list it" }] }),
    ]);
  });

  it("deletes the stored entry when it is set back to Automatic with no note", () => {
    const base = draftOfData(show({ tapeWant: entry({ note: "Old note." }) }));
    const work = setTapeWant(base, { choice: "AUTOMATIC", note: "  " });
    const changes = build(base, work);
    expect(changes).toEqual([expect.objectContaining({ key: "tape-70", kind: "removed", edits: [{ op: "delete", type: "ShowTapeWant", id: 70, rev: 2 }] })]);
    expect(changes[0].lines).toEqual([
      { field: "Tapes page", before: "Never list it", after: null },
      { field: "Reason (private)", before: "Invented reason", after: null },
      { field: "Note on the tapes page", before: "Old note.", after: null },
    ]);
    // Typed again before the save, the entry is an update again.
    expect(build(base, setTapeWant(work, { choice: "NEVER" }))).toEqual([expect.objectContaining({ kind: "changed" })]);
  });

  it("opens a draft kept before the entry was edited here with the stored entry, and sees a stored change as stale", () => {
    const data = show({ tapeWant: entry() });
    const old = draftOfData(show());
    delete old.tapeWants;
    const kept = openKeptShowDraft({ v: 1, base: old, work: old, choice: { kind: "own" } }, data)!;
    expect(kept.work.tapeWants).toEqual(draftOfData(data).tapeWants);
    expect(staleSince(draftOfData(data), draftOfData(show({ tapeWant: entry({ rev: 3 }) })))?.tapeWants).toBe(1);
  });

  it("takes the stored key, ID and version after a save of the new entry alone, and keeps the other change", () => {
    const data = show({ recordingRows: [{ id: 80, rev: 1, recordingTypeId: null, taper: null, lengthMinutes: null, inCirculation: true, featured: false, featuredText: null, source: null, recommended: false, showPlayer: false, pageText: "", publicMark: true, citedAt: [], evidenceOf: 0 }] });
    const base = draftOfData(data);
    const work = patchRecording(setTapeWant(base, { choice: "NEVER" }), "rec-80", { featured: true });
    const changes = build(base, work);
    expect(changes.map((c) => c.key)).toEqual(["rec-80", "tape-new1"]);
    const fresh = show({ ...data, tapeWant: entry({ id: 75, rev: 1, reason: null }) });
    const next = rebaseAfterSave(base, work, changes, new Set(["tape-new1"]), fresh)!;
    expect(next.work.tapeWants).toEqual([expect.objectContaining({ key: "tape-75", id: 75, rev: 1, choice: "NEVER" })]);
    expect(build(next.base, next.work).map((c) => c.key)).toEqual(["rec-80"]);
  });
});
