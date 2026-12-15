import { describe, expect, it } from "vitest";
import type { PlaceDraft, PlaceNameUse } from "./edit-types";
import { buildPlaceEdits } from "./place-edits";

function baseDraft(): PlaceDraft {
  return {
    fields: { placeKindId: "4", pageText: "", publicMark: true },
    parentId: 20,
    parentLabel: "Marin County",
    mainNameId: null,
    names: [
      { key: "name-1", id: 1, rev: 2, removed: false, name: "Old Hall", position: 1, notes: [], citations: [] },
      { key: "name-2", id: 2, rev: 1, removed: false, name: "New Hall", position: 2, notes: [], citations: [] },
    ],
    notes: [],
    citations: [],
    externalIds: [],
    references: [],
  };
}

const build = (change: (draft: PlaceDraft) => void) => {
  const base = baseDraft();
  const draft = structuredClone(base);
  change(draft);
  return buildPlaceEdits(7, 3, base, draft);
};

describe("buildPlaceEdits", () => {
  it("sends only the kind and the parent that changed, with the place's rev; no change sends nothing", () => {
    expect(build(() => {}).edits).toEqual([]);
    expect(build((d) => (d.fields.placeKindId = "")).edits).toEqual([{ op: "update", type: "Place", id: 7, rev: 3, fields: { placeKindId: null } }]);
    expect(build((d) => (d.parentId = null)).edits).toEqual([{ op: "update", type: "Place", id: 7, rev: 3, fields: { parentId: null } }]);
  });

  it("makes a new place of Inside first and points the place at it; a cleared Inside makes none (HSA-515)", () => {
    expect(build((d) => ((d.parentId = -1), (d.parentLabel = "Invented County"))).edits).toEqual([
      { op: "create", type: "Place", ref: "new-place", fields: {} },
      { op: "create", type: "PlaceName", ref: "new-place-name", fields: { placeId: { ref: "new-place" }, name: "Invented County", position: 1 } },
      { op: "update", type: "Place", id: 7, rev: 3, fields: { parentId: { ref: "new-place" } } },
    ]);
    expect(build((d) => ((d.parentId = -1), (d.parentLabel = "Invented County"), (d.parentId = null))).edits).toEqual([{ op: "update", type: "Place", id: 7, rev: 3, fields: { parentId: null } }]);
  });

  it("renames a name with its own rev, and adds a name after the latest one", () => {
    const built = build((d) => {
      d.names[0].name = " Old Hall East ";
      d.names.push({ key: "name-new-1", id: null, rev: 1, removed: false, name: "Third Hall", position: 3, notes: [], citations: [] });
    });
    expect(built.problems).toEqual([]);
    expect(built.edits).toEqual([
      { op: "update", type: "PlaceName", id: 1, rev: 2, fields: { name: "Old Hall East" } },
      { op: "create", type: "PlaceName", fields: { placeId: 7, name: "Third Hall", position: 3 } },
    ]);
  });

  it("saves a reorder as new positions above the highest, so no position is taken twice", () => {
    const built = build((d) => {
      d.names = [d.names[1], d.names[0]];
    });
    expect(built.edits).toEqual([
      { op: "update", type: "PlaceName", id: 2, rev: 1, fields: { position: 3 } },
      { op: "update", type: "PlaceName", id: 1, rev: 2, fields: { position: 4 } },
    ]);
  });

  it("saves a name's note and citation on the name's own record, not the place's", () => {
    const built = build((d) => {
      d.names[0].notes.push({ key: "note-new-1", id: null, rev: 1, removed: false, attachmentId: null, body: " Renamed in 1971. ", publicMark: true, alsoAttachedTo: 0 });
      d.names[0].citations.push({ key: "cite-new-1", id: null, rev: 1, removed: false, aspect: null, sourceId: 9, recordingId: null, contributorId: null, label: "", place: "p. 2", citedOn: "", excerpt: "", note: "" });
    });
    expect(built.problems).toEqual([]);
    expect(built.edits).toEqual([
      { op: "create", type: "Note", ref: "note-new-1", fields: expect.objectContaining({ body: "Renamed in 1971." }) },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "note-new-1" }, entityId: 1 } },
      { op: "create", type: "Citation", fields: expect.objectContaining({ entityId: 1, sourceId: 9, place: "p. 2" }) },
    ]);
  });

  it("deletes a removed name with what hangs from it, and sends nothing for its notes", () => {
    const base = baseDraft();
    base.names[0].notes.push({ key: "note-5", id: 5, rev: 1, removed: false, attachmentId: 6, body: "A note.", publicMark: true, alsoAttachedTo: 0 });
    const draft = structuredClone(base);
    draft.names[0].removed = true;
    expect(buildPlaceEdits(7, 3, base, draft).edits).toEqual([{ op: "delete", type: "PlaceName", id: 1, rev: 2, withParts: true }]);
  });

  it("deletes a removed name with its rev, and refuses a place with no name or a blank name", () => {
    expect(build((d) => (d.names[0].removed = true)).edits).toEqual([{ op: "delete", type: "PlaceName", id: 1, rev: 2, withParts: true }]);
    expect(
      build((d) => {
        d.names.forEach((n) => (n.removed = true));
      }).problems,
    ).toEqual(["A place keeps at least one name."]);
    expect(build((d) => (d.names[1].name = "  ")).problems).toEqual(["Enter each name, or remove the empty one."]);
  });

  const usage = (nameId: number, extra: Partial<PlaceNameUse> = {}): PlaceNameUse => ({ nameId, shows: 0, unnamed: 0, firstYear: null, lastYear: null, outsideIds: 0, mentionedOn: [], ...extra });

  it("says what a new latest name does to the shows with no name of their own", () => {
    const base = baseDraft();
    const draft = structuredClone(base);
    draft.names = [draft.names[1], draft.names[0]];
    const uses = [usage(1), usage(2, { shows: 3, unnamed: 3 })];
    expect(buildPlaceEdits(7, 3, base, draft, uses).notes).toEqual(['3 shows without their own name will show "Old Hall" instead of "New Hall".']);
    // The same order, or no unnamed show: no line.
    expect(buildPlaceEdits(7, 3, base, structuredClone(base), uses).notes).toBeUndefined();
    expect(buildPlaceEdits(7, 3, base, draft, [usage(1), usage(2, { shows: 3 })]).notes).toBeUndefined();
    const one = buildPlaceEdits(7, 3, base, draft, [usage(1), usage(2, { shows: 1, unnamed: 1 })]);
    expect(one.notes).toEqual(['1 show without its own name will show "Old Hall" instead of "New Hall".']);
  });

  it("refuses to remove a name that shows use, that holds an outside ID, or that is mentioned", () => {
    const base = baseDraft();
    const removed = (nameUse: PlaceNameUse) => {
      const draft = structuredClone(base);
      draft.names[0].removed = true;
      return buildPlaceEdits(7, 3, base, draft, [nameUse, usage(2)]).problems;
    };
    expect(removed(usage(1))).toEqual([]);
    expect(removed(usage(1, { shows: 2 }))[0]).toContain('The name "Old Hall" cannot be removed: 2 shows use it');
    expect(removed(usage(1, { outsideIds: 1 }))[0]).toContain("it holds 1 outside ID");
    expect(removed(usage(1, { mentionedOn: ["Show of 1971"] }))[0]).toContain("1 mention names it (Show of 1971)");
    // The latest name with shows that have no name of their own is in use too.
    const latest = structuredClone(base);
    latest.names[1].removed = true;
    expect(buildPlaceEdits(7, 3, base, latest, [usage(1), usage(2, { shows: 2, unnamed: 2 })]).problems[0]).toContain("2 shows use it (2 with no name of their own take the main name)");
  });

  it("sends the main-name mark as a field of the place, and a cleared mark as null (item 194)", () => {
    expect(build((d) => (d.mainNameId = 1)).edits).toEqual([{ op: "update", type: "Place", id: 7, rev: 3, fields: { mainNameId: 1 } }]);
    const base = { ...baseDraft(), mainNameId: 1 };
    expect(buildPlaceEdits(7, 3, base, { ...structuredClone(base), mainNameId: null }).edits).toEqual([{ op: "update", type: "Place", id: 7, rev: 3, fields: { mainNameId: null } }]);
  });

  it("says what a new main name does to the shows with no name of their own; a reorder under a mark changes nothing", () => {
    const uses = [usage(1), usage(2, { shows: 3, unnamed: 3 })];
    const base = baseDraft();
    expect(buildPlaceEdits(7, 3, base, { ...structuredClone(base), mainNameId: 1 }, uses).notes).toEqual(['3 shows without their own name will show "Old Hall" instead of "New Hall".']);
    const marked = { ...baseDraft(), mainNameId: 2 };
    const reordered = structuredClone(marked);
    reordered.names = [reordered.names[1], reordered.names[0]];
    expect(buildPlaceEdits(7, 3, marked, reordered, uses).notes).toBeUndefined();
  });

  it("refuses to remove the chosen main name, and a main name that is not one of the place's names", () => {
    const base = { ...baseDraft(), mainNameId: 1 };
    const draft = structuredClone(base);
    draft.names[0].removed = true;
    expect(buildPlaceEdits(7, 3, base, draft).problems).toEqual(['The name "Old Hall" is the main name, so it cannot be removed. First choose another main name.']);
    // Another main name in the same save lets it go.
    expect(buildPlaceEdits(7, 3, base, { ...draft, mainNameId: 2 }).problems).toEqual([]);
    expect(build((d) => (d.mainNameId = 99)).problems).toEqual(["The main name is not one of this place's names. Choose one of its names as the main name."]);
  });
});
