import { describe, expect, it } from "vitest";
import type { PlaceDraft } from "./edit-types";
import { buildPlaceEdits } from "./place-edits";

function baseDraft(): PlaceDraft {
  return {
    fields: { placeKindId: "4", pageText: "", publicMark: true },
    parentId: 20,
    parentLabel: "Marin County",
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
      d.names[0].citations.push({ key: "citation-new-1", id: null, rev: 1, removed: false, aspect: "", kind: "source", target: "9", targetLabel: "", place: "p. 2", citedOn: "", excerpt: "", note: "" });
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
});
