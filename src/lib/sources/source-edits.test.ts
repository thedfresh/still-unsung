import { describe, expect, it } from "vitest";
import { NO_DATE } from "@/lib/records/edit-values";
import type { SourceDraft } from "./edit-types";
import { SOURCE_TEXT_MAX, SOURCE_TEXT_TOO_LONG } from "@/lib/validation/source-text";
import { buildSourceEdits } from "./source-edits";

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

  it("never sends the title, the date or the creators of a source linked to Zotero", () => {
    const built = build(true, (d) => {
      d.fields.title = "Changed";
      d.date.year = "1999";
      d.creators[0].removed = true;
      d.fields.creditLine = "Courtesy of the estate";
    });
    expect(built.edits).toEqual([{ op: "update", type: "Source", id: 9, rev: 4, fields: { creditLine: "Courtesy of the estate" } }]);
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
    expect(built.problems).toEqual(["Enter the key.", "Enter the title.", "Content 1 needs a work.", "The version of content 2 must be a whole number."]);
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

  it("changes a creator by a create at a new position and a delete, with no rev, because a creator has none", () => {
    const built = build(false, (d) => {
      d.creators[0].personId = 12;
      d.creators.push({ key: "creator-new-1", id: null, rev: 1, removed: false, name: "B. Editor", creatorType: "editor", personId: null, personLabel: "", position: 2 });
    });
    expect(built.edits).toEqual([
      { op: "create", type: "SourceCreator", fields: { sourceId: 9, position: 2, name: "A. Writer", creatorType: "author", personId: 12 } },
      { op: "delete", type: "SourceCreator", id: 1 },
      { op: "create", type: "SourceCreator", fields: { sourceId: 9, position: 3, name: "B. Editor", creatorType: "editor", personId: null } },
    ]);
  });
});
