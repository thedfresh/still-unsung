import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import "@/components/admin/editor-edge-mocks";
import { SourceEditor } from "@/components/admin/source-editor/source-editor";
import type { SourceEditData } from "@/lib/sources/edit-types";

// HSA-472: the source editor. A source linked to Zotero gets its title, date and creators from Zotero:
// they are read-only, and its private text stays editable. It replaces the browser tests of the source
// editor. What the save writes is in `tests/db/place-source-editors.test.ts`.

afterEach(cleanup);

function data(linked: boolean): SourceEditData {
  return {
    id: 60,
    rev: 1,
    name: "Invented Notebook",
    publicHref: null,
    neighbours: { previous: null, next: null },
    linked,
    zoteroKey: linked ? "ZK1" : "",
    kindChoices: [],
    citedBy: [],
    linkSystems: [],
    referenceKinds: [],
    aspects: [],
    oldAddresses: [],
    backlinks: [],
    changes: [],
    draft: {
      fields: { pageText: "", publicMark: true, key: "invented-notebook", sourceKindId: "", title: "Invented Notebook", licenseCode: "", licenseUrl: "", rightsHolder: "", creditLine: "", sourceUrl: "", extractedText: "" },
      date: { year: "1978", month: "", day: "", endYear: "", endMonth: "", endDay: "", asWritten: "", certainty: "CONFIRMED" },
      otherNames: [],
      creators: [{ key: "creator-1", id: 1, rev: 1, removed: false, name: "Invented Author", creatorType: "author", personId: null, personLabel: "", position: 1 }],
      contents: [],
      notes: [],
      citations: [],
      externalIds: [],
      references: [],
    },
  } as SourceEditData;
}

const show = (linked: boolean) => render(<SourceEditor data={data(linked)} recent={[]} kept={null} />);

describe("a source linked to Zotero", () => {
  it("has no Title box and no date fields, and says Zotero gives them", () => {
    show(true);
    expect(screen.queryByRole("textbox", { name: "Title" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: /^Year/ })).toBeNull();
    expect(screen.getByText(/This source is linked to Zotero \(key ZK1\)\. Zotero gives its title, date and creators, so they are read-only here\. Title: Invented Notebook/)).toBeTruthy();
  });

  it("lists its creators as read-only lines, with no form for them", () => {
    show(true);
    expect(screen.getByText("Invented Author (author)")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Name of creator 1" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add a creator" })).toBeNull();
  });

  it("keeps its private text editable", () => {
    show(true);
    expect(screen.getByRole("textbox", { name: /^Stored text/ })).toBeTruthy();
  });
});

describe("a source with no Zotero record", () => {
  it("has a Title box with the title, and its creators as a form", () => {
    show(false);
    expect((screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement).value).toBe("Invented Notebook");
    expect((screen.getByRole("textbox", { name: "Name of creator 1" }) as HTMLInputElement).value).toBe("Invented Author");
    expect(screen.getByRole("button", { name: "Add a creator" })).toBeTruthy();
  });

  it("adds a content that moves up and down and can be removed", () => {
    show(false);
    expect(screen.getByText("No contents.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add a content" }));
    expect(screen.getByRole("button", { name: "Move content 1 up" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move content 1 down" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove content 1" }));
    expect(screen.getByText("No contents.")).toBeTruthy();
  });
});
