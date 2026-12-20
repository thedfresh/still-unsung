import { describe, expect, it } from "vitest";
import { buildGuidePageEdits, newGuidePageEdits, readNewGuidePage, type GuidePageDraft } from "./edits";

const base: GuidePageDraft = { title: "About", body: "Old text.", publicMark: true };
const page = { id: 7, rulesPage: false };

describe("the guide page editor's edits (HSA-629)", () => {
  it("sends one update with only the changed fields", () => {
    expect(buildGuidePageEdits(page, 3, base, base)).toEqual({ edits: [], problems: [] });
    const built = buildGuidePageEdits(page, 3, base, { title: " About us ", body: "New [[song:Invented Tune]].", publicMark: true });
    expect(built.problems).toEqual([]);
    expect(built.edits).toEqual([{ op: "update", type: "GuidePage", id: 7, rev: 3, fields: { title: "About us", body: "New [[song:Invented Tune]]." } }]);
  });

  it("sends the public mark, except for the import rules page", () => {
    const work = { ...base, publicMark: false };
    expect(buildGuidePageEdits(page, 1, base, work).edits[0].fields).toEqual({ isPublic: false });
    expect(buildGuidePageEdits({ id: 7, rulesPage: true }, 1, base, work).edits).toEqual([]);
  });

  it("refuses an empty title", () => {
    expect(buildGuidePageEdits(page, 1, base, { ...base, title: "  " }).problems).toEqual(["Give the page a title."]);
  });
});

describe("a new guide page (HSA-629)", () => {
  it("checks the title and the address name as a slug", () => {
    expect(readNewGuidePage(" Tapes we want ", " tapes-wanted ")).toEqual({ ok: true, title: "Tapes we want", slug: "tapes-wanted" });
    expect(readNewGuidePage("", "x")).toEqual({ ok: false, error: "Give the page a title." });
    expect(readNewGuidePage("Tapes", "")).toEqual({ ok: false, error: "Give the page an address name." });
    const bad = readNewGuidePage("Tapes", "Tapes Wanted");
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.error).toMatch(/^An address name uses lowercase letters/);
    expect(readNewGuidePage("Rules", "agent-import-rules").ok).toBe(false);
  });

  it("makes the page not public, with no text", () => {
    expect(newGuidePageEdits("Tapes", "tapes-wanted")).toEqual([
      { op: "create", type: "GuidePage", ref: "new-guide-page", fields: { title: "Tapes", slug: "tapes-wanted", body: "", isPublic: false } },
    ]);
  });
});
