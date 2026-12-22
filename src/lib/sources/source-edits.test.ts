import { describe, expect, it } from "vitest";
import { NO_DATE } from "@/lib/records/edit-values";
import type { SourceDraft } from "./edit-types";
import { SOURCE_TEXT_MAX, SOURCE_TEXT_TOO_LONG } from "@/lib/validation/source-text";
import { buildSourceEdits, withShownSlug } from "./source-edits";

function baseDraft(): SourceDraft {
  return {
    fields: {
      key: "test-list",
      sourceKindId: "2",
      title: "Synthetic notebook",
      licenseCode: "",
      licenseUrl: "",
      rightsHolder: "",
      creditLine: "",
      sourceUrl: "",
      extractedText: "",
      pageText: "",
      publicMark: true,
    },
    date: { ...NO_DATE, year: "1978" },
    otherNames: [],
    creators: [{ key: "creator-1", id: 1, rev: 1, removed: false, name: "A. Writer", creatorType: "author", personId: null, personLabel: "", position: 1 }],
    contents: [{ key: "content-5", id: 5, rev: 2, removed: false, workId: 40, workLabel: "Test Song", versionId: "", versionLabel: "", place: "p. 3", position: "1" }],
    notes: [],
    citations: [],
    externalIds: [],
    references: [],
  };
}

const build = (linked: boolean, change: (draft: SourceDraft) => void) => {
  const base = baseDraft();
  const draft = structuredClone(base);
  change(draft);
  return buildSourceEdits(9, 4, linked, base, draft);
};

describe("withShownSlug (item 208)", () => {
  it("sends a typed address for an album, and drops it for any other kind, a badly formed one too", () => {
    const base = baseDraft();
    const draft = { ...base, fields: { ...base.fields, slug: "Bad Slug" } };
    expect(withShownSlug(base, draft, true)).toBe(draft);
    expect(buildSourceEdits(9, 4, false, base, withShownSlug(base, draft, false))).toEqual({ edits: [], problems: [] });
  });
});

describe("buildSourceEdits", () => {
  it("sends only the fields that changed, with the source's rev; no change sends nothing", () => {
    expect(build(false, () => {}).edits).toEqual([]);
    const built = build(false, (d) => {
      d.fields.rightsHolder = "The estate";
      d.fields.title = "Notebook, second copy";
      d.date.year = "1979";
    });
    expect(built.edits).toEqual([{ op: "update", type: "Source", id: 9, rev: 4, fields: { rightsHolder: "The estate", title: "Notebook, second copy", dateYear: 1979 } }]);
  });

  it("sends the title of a source linked to Zotero, but never its date or creators", () => {
    const built = build(true, (d) => {
      d.fields.title = "Changed";
      d.date.year = "1999";
      d.creators[0].removed = true;
      d.fields.creditLine = "Courtesy of the estate";
    });
    expect(built.edits).toEqual([{ op: "update", type: "Source", id: 9, rev: 4, fields: { creditLine: "Courtesy of the estate", title: "Changed" } }]);
  });

  it("sends the extracted text for a linked source too, as it is typed, and refuses a text that is too long", () => {
    const linked = build(true, (d) => (d.fields.extractedText = "  Line one.\nLine two.\n"));
    expect(linked.edits).toEqual([{ op: "update", type: "Source", id: 9, rev: 4, fields: { extractedText: "  Line one.\nLine two.\n" } }]);
    expect(build(true, (d) => (d.fields.extractedText = "   ")).edits).toEqual([]);
    expect(build(false, (d) => (d.fields.extractedText = "x".repeat(SOURCE_TEXT_MAX + 1))).problems).toEqual([SOURCE_TEXT_TOO_LONG]);
  });

  it("asks for a title, a key, and a work and a whole number in each content", () => {
    const built = build(false, (d) => {
      d.fields.title = " ";
      d.fields.key = "";
      d.contents[0].workId = null;
      d.contents.push({ key: "content-new-1", id: null, rev: 1, removed: false, workId: 41, workLabel: "Other", versionId: "x", versionLabel: "", place: "", position: "" });
    });
    expect(built.problems).toEqual(["Enter the key.", "Enter the title.", "Every content needs a work.", "The version of Other must be a whole number."]);
  });

  it("makes a new work first, once for one title, and points each content at it (HSA-515)", () => {
    const base = baseDraft();
    const draft = structuredClone(base);
    draft.contents[0].workId = -1;
    draft.contents[0].workLabel = "Invented Song";
    draft.contents.push({ key: "content-new-1", id: null, rev: 1, removed: false, workId: -1, workLabel: "Invented Song", versionId: "", versionLabel: "", place: "p. 9", position: "" });
    draft.contents.push({ key: "content-new-2", id: null, rev: 1, removed: true, workId: -2, workLabel: "Dropped Song", versionId: "", versionLabel: "", place: "", position: "" });
    const built = buildSourceEdits(9, 4, false, base, draft, 3);
    expect(built.problems).toEqual([]);
    expect(built.edits).toEqual([
      { op: "create", type: "Work", ref: "new-work-1", fields: { title: "Invented Song", workKindId: 3 } },
      { op: "update", type: "SourceWork", id: 5, rev: 2, fields: { workId: { ref: "new-work-1" } } },
      { op: "create", type: "SourceWork", fields: { sourceId: 9, workId: { ref: "new-work-1" }, versionId: null, place: "p. 9", position: null } },
    ]);
  });

  it("makes no work when the content's work changes back before the save, and asks for a work kind when there is none (HSA-515)", () => {
    expect(build(false, (d) => Object.assign(d.contents[0], { workId: 40, workLabel: "Test Song" })).edits).toEqual([]);
    const draft = structuredClone(baseDraft());
    draft.contents[0].workId = -1;
    draft.contents[0].workLabel = "Invented Song";
    const built = buildSourceEdits(9, 4, false, baseDraft(), draft, null);
    expect(built.problems).toEqual(["A new work needs a work kind. Add one in the lists first."]);
    expect(built.edits.some((e) => e.type === "Work")).toBe(false);
  });

  it("creates, updates and deletes content rows, each update with its own rev", () => {
    const built = build(false, (d) => {
      d.contents[0].place = "p. 4";
      d.contents.push({ key: "content-new-1", id: null, rev: 1, removed: false, workId: 41, workLabel: "Other", versionId: "7", versionLabel: "", place: "", position: "2" });
    });
    expect(built.edits).toEqual([
      { op: "update", type: "SourceWork", id: 5, rev: 2, fields: { place: "p. 4" } },
      { op: "create", type: "SourceWork", fields: { sourceId: 9, workId: 41, versionId: 7, place: null, position: 2 } },
    ]);
    expect(build(false, (d) => (d.contents[0].removed = true)).edits).toEqual([{ op: "delete", type: "SourceWork", id: 5, rev: 2 }]);
  });

  it("changes a creator in place, with no rev because a creator has none, and adds a new one after every stored one", () => {
    const built = build(false, (d) => {
      d.creators[0].personId = 12;
      d.creators.push({ key: "creator-new-1", id: null, rev: 1, removed: false, name: "B. Editor", creatorType: "editor", personId: null, personLabel: "", position: 2 });
    });
    expect(built.edits).toEqual([
      { op: "update", type: "SourceCreator", id: 1, fields: { personId: 12 } },
      { op: "create", type: "SourceCreator", fields: { sourceId: 9, position: 2, name: "B. Editor", creatorType: "editor", personId: null } },
    ]);
  });

  it("saves the creators in the draft's order: a moved creator and every creator after it take new positions in place", () => {
    const creator = (id: number, name: string) => ({ key: `creator-${id}`, id, rev: 1, removed: false, name, creatorType: "author", personId: null, personLabel: "", position: id });
    const base: SourceDraft = { ...baseDraft(), creators: [creator(1, "A. Writer"), creator(2, "B. Writer"), creator(3, "C. Writer")] };
    const draft = structuredClone(base);
    // C moves up above B: A stays, C stays at position 3, B moves after it. No row is made again.
    draft.creators = [draft.creators[0], draft.creators[2], draft.creators[1]];
    expect(buildSourceEdits(9, 4, false, base, draft).edits).toEqual([{ op: "update", type: "SourceCreator", id: 2, fields: { position: 4 } }]);
    // A changed creator keeps its place, and the creators after it are not written.
    const changed = structuredClone(base);
    changed.creators[0].name = "A. Writer Jr.";
    expect(buildSourceEdits(9, 4, false, base, changed).edits).toEqual([{ op: "update", type: "SourceCreator", id: 1, fields: { name: "A. Writer Jr." } }]);
    // A new creator in the middle: the creators after it move after it.
    const added = structuredClone(base);
    added.creators.splice(1, 0, { key: "creator-new-1", id: null, rev: 1, removed: false, name: "N. Writer", creatorType: "author", personId: null, personLabel: "", position: 0 });
    expect(buildSourceEdits(9, 4, false, base, added).edits).toEqual([
      { op: "create", type: "SourceCreator", fields: { sourceId: 9, position: 4, name: "N. Writer", creatorType: "author", personId: null } },
      { op: "update", type: "SourceCreator", id: 2, fields: { position: 5 } },
      { op: "update", type: "SourceCreator", id: 3, fields: { position: 6 } },
    ]);
  });
});
