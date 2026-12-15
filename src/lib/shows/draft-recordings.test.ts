import { describe, expect, it } from "vitest";
import { recordingInUseWords } from "@/lib/data/wording/evidence";
import { recordingRef } from "@/lib/data/wording/review";
import { addExternalId, patchExternalId, removeExternalId } from "@/lib/records/record-panel";
import { draftOfData, staleSince, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { withPanel } from "./draft-panels";
import { rebaseAfterSave } from "./draft-rebase";
import { addRecording, citableRecordings, deleteRefusal, fillRecordings, patchRecording, recordingLine, removeRecording } from "./draft-recordings";
import type { EditPanel, EditRecording, ShowEditData } from "./edit-types";
import { editShowData } from "./test-objects";

// HSA-360: the show's recordings and the outside IDs of each record, in the show editor's draft.
// Invented data only: show 1, recordings 80 and 81, outside ID 90 on the show.

const panel = (entityId: number, over: Partial<EditPanel> = {}): EditPanel => ({ entityId, notes: [], mentions: [], citations: [], externalIds: [], facts: { links: [], changes: [] }, ...over });
const recording = (id: number, over: Partial<EditRecording> = {}): EditRecording => ({
  id,
  rev: 2,
  recordingTypeId: 1,
  taper: { id: 7, label: "Invented Taper" },
  lengthMinutes: 90,
  inCirculation: true,
  featured: false,
  featuredText: null,
  source: null,
  recommended: false,
  showPlayer: false,
  pageText: "",
  publicMark: true,
  citedAt: [],
  evidenceOf: 0,
  ...over,
});
const show = (over: Partial<ShowEditData> = {}): ShowEditData =>
  editShowData({
    status: "TOOK_PLACE",
    panels: {
      show: panel(1, { externalIds: [{ key: "external-90", id: 90, rev: 3, linkSystemId: 1, value: "inv-1980", removed: false }] }),
      "rec-80": panel(80),
      "rec-81": panel(81),
    },
    recordingRows: [recording(80), recording(81, { recordingTypeId: 2, taper: null, lengthMinutes: null, citedAt: ['segment "Invented Song"'], evidenceOf: 1 })],
    ...over,
  });
const systems = [{ id: 1, label: "Invented Archive" }, { id: 2, label: "Invented Tapes" }];
const build = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, [], null, [], [], [], [], systems);

describe("the show's recordings", () => {
  it("names a recording one way in the choice, the review title and the panel words", () => {
    expect(recordingRef("SBD", 12)).toBe("SBD recording #12");
    expect(recordingRef(null, null)).toBe("recording (new)");
  });

  it("leaves a recording that the draft deletes out of what a citation can name", () => {
    const doc = removeRecording(draftOfData(show()), "rec-80");
    const choices = [{ id: 80, label: "SBD recording #80" }, { id: 81, label: "AUD recording #81" }];
    expect(citableRecordings(choices, doc.recordings)).toEqual([choices[1]]);
    expect(citableRecordings(choices, removeRecording(doc, "rec-80", false).recordings)).toEqual(choices);
  });

  it("reads each recording with its type, and words its line", () => {
    const doc = draftOfData(show());
    expect(doc.recordings!.map((r) => [r.key, r.typeLabel, r.length])).toEqual([["rec-80", "SBD", "90"], ["rec-81", "AUD", ""]]);
    expect(recordingLine(doc.recordings![0])).toBe("SBD · taper Invented Taper · 90 min · in circulation");
    // No taper: the systems of its outside IDs name where it is.
    expect(recordingLine({ ...doc.recordings![1], featured: true }, ["Invented Archive"])).toBe("AUD · Invented Archive · length not known · in circulation · featured");
  });

  it("adds a recording with every field in one create, and a blank one is no change until removed", () => {
    const base = draftOfData(show());
    const added = addRecording(base);
    const key = added.recordings!.at(-1)!.key;
    expect(key).toBe("rec-new1");
    const filled = patchRecording(added, key, { recordingTypeId: 2, typeLabel: "AUD", taper: { id: 7, label: "Invented Taper" }, length: " 75 ", inCirculation: false, featured: true, featuredText: " The best one. ", source: " Invented source. ", recommended: true, showPlayer: true, pageText: "Words.", publicMark: false });
    const [change] = build(base, filled);
    expect(change).toMatchObject({ key, kind: "new", title: "Recording: AUD recording (new)" });
    expect(change.edits).toEqual([
      { op: "create", type: "Recording", fields: { showId: 1, recordingTypeId: 2, taperId: 7, lengthMinutes: 75, inCirculation: false, featured: true, featuredText: "The best one.", source: "Invented source.", recommended: true, showPlayer: true, pageText: "Words.", isPublic: false } },
    ]);
    expect(change.lines.map((l) => [l.field, l.after])).toEqual([
      ["Type", "AUD"], ["Taper", "Invented Taper"], ["Length", "75 min"], ["In circulation", "No"], ["Featured", "Yes"], ["Featured text", "The best one."], ["Source", "Invented source."], ["Recommended", "Yes"], ["Show player", "Yes"], ["Page text", "Words."], ["Who sees it", "Private"],
    ]);
    // A new recording removed leaves the draft.
    expect(removeRecording(filled, key).recordings).toEqual(base.recordings);
  });

  it("updates only the fields that changed, and refuses a length that is not whole minutes", () => {
    const base = draftOfData(show());
    const edited = patchRecording(base, "rec-80", { taper: null, length: "", featured: true });
    const [change] = build(base, edited);
    expect(change.edits).toEqual([{ op: "update", type: "Recording", id: 80, rev: 2, fields: { taperId: null, lengthMinutes: null, featured: true } }]);
    expect(change.lines).toEqual([
      { field: "Taper", before: "Invented Taper", after: null },
      { field: "Length", before: "90 min", after: null },
      { field: "Featured", before: "No", after: "Yes" },
    ]);
    expect(build(base, patchRecording(base, "rec-80", { length: "1h 30" }))[0].error).toBe("Length: enter the minutes as a whole number, such as 90.");
  });

  it("deletes a recording with what hangs from it, but not one that a citation or a saved change names", () => {
    const base = draftOfData(show());
    const [change] = build(base, removeRecording(base, "rec-80"));
    expect(change).toMatchObject({ key: "rec-80", kind: "removed", edits: [{ op: "delete", type: "Recording", id: 80, rev: 2, withParts: true }] });
    expect(change.error).toBeUndefined();
    const named = base.recordings![1];
    expect(deleteRefusal(named)).toBe('This recording cannot be deleted: 1 citation names it (segment "Invented Song"). It is also the evidence for 1 change, so it stays.');
    expect(recordingInUseWords({ citedAt: [], evidenceOf: 2 })).toBe("This recording is the evidence for 2 changes and cannot be deleted.");
    expect(recordingInUseWords({ citedAt: ["set 1"], evidenceOf: 0 })).toBe("This recording cannot be deleted: 1 citation names it (set 1). Remove the citations first.");
    expect(recordingInUseWords({ citedAt: [], evidenceOf: 0 })).toBeNull();
    expect(build(base, removeRecording(base, "rec-81"))[0].error).toBe(deleteRefusal(named));
    // Kept again: no change.
    expect(build(base, removeRecording(removeRecording(base, "rec-80"), "rec-80", false))).toEqual([]);
  });

  it("a draft kept before the recordings opens with the stored ones", () => {
    const stored = draftOfData(show());
    const old = { ...stored, recordings: undefined };
    expect(fillRecordings(old, stored).recordings).toEqual(stored.recordings);
  });

  it("makes a new taper first, and the recording points at the new person's ref (HSA-513)", () => {
    const base = draftOfData(show());
    const work = patchRecording(base, "rec-81", { taper: { id: -3, label: "Invented New Taper" } });
    const changes = build(base, work);
    expect(changes.map((c) => c.key)).toEqual(["np-3", "rec-81"]);
    expect(changes[0].edits).toEqual([{ op: "create", type: "Person", ref: "new-person-3", fields: { name: "Invented New Taper" } }]);
    expect(changes[1].edits[0].fields?.taperId).toEqual({ ref: "new-person-3" });
    expect(changes[1].needs).toContain("np-3");
  });

  it("makes no new person once the taper is a stored person again", () => {
    const base = draftOfData(show());
    const made = patchRecording(base, "rec-81", { taper: { id: -3, label: "Invented New Taper" } });
    const back = patchRecording(made, "rec-81", { taper: { id: 7, label: "Invented Taper" } });
    expect(build(base, back).map((c) => c.key)).toEqual(["rec-81"]);
  });
});

describe("the outside IDs of a record in the show editor", () => {
  it("adds, edits and removes an outside ID on the show and on a recording, each its own change", () => {
    const base = draftOfData(show());
    let work = withPanel(base, "show", (p) => patchExternalId(p, "external-90", { value: " inv-1980-b " }));
    work = withPanel(work, "rec-80", (p, newKey) => addExternalId(p, newKey("external"), 2));
    work = withPanel(work, "rec-80", (p) => patchExternalId(p, "external-new1", { value: "tape-7" }));
    const changes = build(base, work);
    expect(changes.map((c) => [c.key, c.kind, c.title])).toEqual([
      ["external-90", "changed", "The Invented Archive ID on the show"],
      ["external-new1", "new", "The Invented Tapes ID on the SBD recording #80"],
    ]);
    expect(changes.flatMap((c) => c.edits)).toEqual([
      { op: "update", type: "ExternalId", id: 90, rev: 3, fields: { value: "inv-1980-b" } },
      { op: "create", type: "ExternalId", fields: { entityId: 80, linkSystemId: 2, value: "tape-7" } },
    ]);
    expect(changes[1].lines).toEqual([
      { field: "System", before: null, after: "Invented Tapes" },
      { field: "Value", before: null, after: "tape-7" },
    ]);
    const removed = build(base, withPanel(base, "show", (p) => removeExternalId(p, "external-90")));
    expect(removed.map((c) => [c.kind, c.edits])).toEqual([["removed", [{ op: "delete", type: "ExternalId", id: 90, rev: 3 }]]]);
    // A blank value cannot save.
    const blank = withPanel(base, "show", (p, newKey) => addExternalId(p, newKey("external"), 1));
    expect(build(base, blank)[0].error).toBe("Enter the value of each outside ID.");
  });

  it("refuses a repeat of a system and value anywhere in the record's rows, takes a removal back, and counts them as stale", () => {
    const base = draftOfData(show());
    // A new row that repeats the stored one: the error is on the new row only.
    let work = withPanel(base, "show", (p, newKey) => addExternalId(p, newKey("external"), 1));
    work = withPanel(work, "show", (p) => patchExternalId(p, "external-new1", { value: " inv-1980 " }));
    expect(build(base, work).map((c) => [c.key, c.error])).toEqual([["external-new1", 'The Invented Archive ID "inv-1980" no. 2 on the show repeats another: the same system and value.']]);
    // Another system, or the repeat removed, is fine.
    expect(build(base, withPanel(work, "show", (p) => patchExternalId(p, "external-new1", { linkSystemId: 2 })))[0].error).toBeUndefined();
    // A removed stored row comes back with Keep: no change is left.
    const removed = withPanel(base, "show", (p) => removeExternalId(p, "external-90"));
    expect(removed.panels.show.externalIds![0].removed).toBe(true);
    expect(build(base, withPanel(removed, "show", (p) => removeExternalId(p, "external-90", false)))).toEqual([]);
    // A saved change of an outside ID makes a kept draft stale.
    const later = draftOfData(show({ panels: { show: panel(1, { externalIds: [{ key: "external-90", id: 90, rev: 4, linkSystemId: 1, value: "inv-1980", removed: false }] }), "rec-80": panel(80), "rec-81": panel(81) } }));
    expect(staleSince(base, later)).toMatchObject({ externalIds: 1 });
  });

  it("a recording that is deleted takes its outside IDs, and its panel makes no change of its own", () => {
    const base = draftOfData(show());
    const work = removeRecording(withPanel(base, "rec-80", (p, newKey) => addExternalId(p, newKey("external"), 1)), "rec-80");
    expect(build(base, work).map((c) => c.key)).toEqual(["rec-80"]);
  });

  it("after a save of some changes, a saved recording and outside ID take their stored keys; the rest stays as typed", () => {
    const base = draftOfData(show());
    let work = addRecording(base);
    work = patchRecording(work, "rec-new1", { length: "60" });
    work = withPanel(work, "show", (p, newKey) => addExternalId(p, newKey("external"), 1));
    work = withPanel(work, "show", (p) => patchExternalId(p, "external-new2", { value: "inv-new" }));
    work = patchRecording(work, "rec-80", { featured: true });
    const changes = build(base, work);
    expect(changes.map((c) => c.key)).toEqual(["rec-80", "rec-new1", "external-new2"]);
    const fresh = show({
      recordingRows: [...show().recordingRows, recording(95, { lengthMinutes: 60, taper: null, recordingTypeId: null })],
      panels: {
        ...show().panels,
        show: panel(1, { externalIds: [show().panels.show.externalIds![0], { key: "external-96", id: 96, rev: 1, linkSystemId: 1, value: "inv-new", removed: false }] }),
        "rec-95": panel(95),
      },
    });
    const next = rebaseAfterSave(base, work, changes, new Set(["rec-new1", "external-new2"]), fresh)!;
    expect(next.work.recordings!.map((r) => [r.key, r.id, r.featured])).toEqual([["rec-80", 80, true], ["rec-81", 81, false], ["rec-95", 95, false]]);
    expect(next.work.panels.show.externalIds!.map((e) => e.key)).toEqual(["external-90", "external-96"]);
    // Only the unsaved recording change is left.
    expect(build(next.base, next.work).map((c) => c.key)).toEqual(["rec-80"]);
  });
});
