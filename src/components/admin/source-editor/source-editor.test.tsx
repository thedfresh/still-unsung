import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import "@/components/admin/editor-edge-mocks";
import { SourceEditor } from "@/components/admin/source-editor/source-editor";
import type { SourceEditData } from "@/lib/sources/edit-types";

// HSA-472: the source editor. A source linked to Zotero gets its date and creators from Zotero:
// they are read-only; the site owns its title (item 205), and its private text stays editable. It replaces the browser tests of the source
// editor. What the save writes is in `tests/db/place-source-editors.test.ts`.

afterEach(cleanup);

function data(linked: boolean): SourceEditData {
  return {
    id: 60,
    rev: 1,
    name: "Invented Notebook",
    publicHref: null,
    linked,
    zoteroKey: linked ? "ZK1" : "",
    kindChoices: [{ id: 1, label: "album" }, { id: 2, label: "book" }],
    newWorkKindId: 1,
    citedBy: [],
    card: {
      kind: linked ? "Source · notebook · Zotero" : "Source · notebook",
      line: "Cited for 3 facts · no text yet",
      groups: [
        {
          key: "show",
          title: "Shows",
          count: 2,
          listed: 2,
          rows: [
            { key: "fact-1", label: "1978-03-17 Invented Hall", detail: "the date", href: "/admin/shows/7" },
            { key: "fact-2", label: "1979-01-02 Invented Barn", detail: "the whole record", href: "/admin/shows/8" },
          ],
        },
        { key: "work", title: "Songs", count: 1, listed: 1, rows: [{ key: "fact-3", label: 'Song "Invented Song"', detail: "the credit", href: "/admin/works/9" }] },
      ],
    },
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

const show = (linked: boolean) => {
  render(<SourceEditor data={data(linked)} recent={[]} kept={null} />);
};

describe("a source linked to Zotero", () => {
  it("has a Title box (the site owns the title) and no date fields, and says Zotero gives the date", () => {
    show(true);
    expect((screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement).value).toBe("Invented Notebook");
    expect(screen.queryByRole("textbox", { name: /^Year/ })).toBeNull();
    expect(screen.getByText(/This source is linked to Zotero \(key ZK1\)\. Zotero gives its date and creators, so they are read-only here\./)).toBeTruthy();
  });

  it("lists its creators as read-only lines, with no form for them", () => {
    show(true);
    expect(screen.getByText("Invented Author (author)")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Name of Invented Author" })).toBeNull();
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
    expect((screen.getByRole("textbox", { name: "Name of Invented Author" }) as HTMLInputElement).value).toBe("Invented Author");
    expect(screen.getByRole("button", { name: "Add a creator" })).toBeTruthy();
  });

  it("adds contents that move with ↑ ↓, with no typed order, and can be deleted", () => {
    show(false);
    expect(screen.getByText("No contents.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add a content" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a content" }));
    expect(screen.queryByRole("textbox", { name: /^Order of content/ })).toBeNull();
    // Two new contents read alike, so each gets a word that tells them apart (HSA-538).
    expect((screen.getByRole("button", { name: "Move down the new work no. 1" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Move down the new work no. 2" }) as HTMLButtonElement).disabled).toBe(true);
    expect(menuOf("the new work no. 1")).toEqual(["Delete"]);
    fireEvent.click(screen.getByRole("button", { name: "More for the new work no. 2" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    // One new content is left: it reads "the new work", with no number.
    fireEvent.click(screen.getByRole("button", { name: "More for the new work" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.getByText("No contents.")).toBeTruthy();
  });

  it("names each content by its work, never by its number (HSA-538)", () => {
    const one = data(false);
    one.draft.contents.push({ key: "content-1", id: 5, rev: 1, removed: false, workId: 41, workLabel: "Invented Song", versionId: "", versionLabel: "", place: "", position: "1" });
    render(<SourceEditor data={one} recent={[]} kept={null} />);
    expect(screen.getByRole("textbox", { name: /^Where in the source, Invented Song/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "More for Invented Song" })).toBeTruthy();
  });

  it("names each creator by its saved name, and moves a creator down with its ↓ button", () => {
    const two = data(false);
    two.draft.creators.push({ key: "creator-2", id: 2, rev: 1, removed: false, name: "Invented Editor", creatorType: "editor", personId: null, personLabel: "", position: 2 });
    render(<SourceEditor data={two} recent={[]} kept={null} />);
    expect(screen.getByRole("textbox", { name: "Type of Invented Editor" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Move down Invented Author" }));
    const names = screen.getAllByRole("textbox", { name: /^Name of Invented / }) as HTMLInputElement[];
    expect(names.map((box) => [box.getAttribute("aria-label") ?? box.labels?.[0]?.textContent, box.value])).toEqual([
      [expect.stringContaining("Name of Invented Editor"), "Invented Editor"],
      [expect.stringContaining("Name of Invented Author"), "Invented Author"],
    ]);
  });

  it("keeps a creator's label while its name is typed", () => {
    show(false);
    fireEvent.change(screen.getByRole("textbox", { name: "Name of Invented Author" }), { target: { value: "Invented Writer" } });
    expect((screen.getByRole("textbox", { name: "Name of Invented Author" }) as HTMLInputElement).value).toBe("Invented Writer");
  });
});

// HSA-537: the list card lists the facts the source supports, by record kind; the panel keeps every field.
describe("a source's list card", () => {
  it("reads the kind line and the cited line, and lists the facts by record kind, each a link to its record", () => {
    show(false);
    const card = screen.getByRole("region", { name: "Source · notebook: Invented Notebook" });
    expect(within(card).getByText("Cited for 3 facts · no text yet")).toBeTruthy();
    const strips = [...card.querySelectorAll("[data-role-group]")].map((group) => [group.querySelector("h2")?.textContent, group.querySelector("[data-role-count]")?.textContent]);
    expect(strips).toEqual([
      ["Shows", "2"],
      ["Songs", "1"],
    ]);
    const shows = within(within(card).getByRole("list", { name: "Shows" })).getAllByRole("link");
    expect(shows.map((row) => [row.textContent, row.getAttribute("href")])).toEqual([
      ["1978-03-17 Invented Hallthe date", "/admin/shows/7"],
      ["1979-01-02 Invented Barnthe whole record", "/admin/shows/8"],
    ]);
    expect(within(within(card).getByRole("list", { name: "Songs" })).getByRole("link").getAttribute("href")).toBe("/admin/works/9");
  });
});

describe("the address of a source (item 208)", () => {
  it("shows for an album only", () => {
    show(false);
    const address = () => screen.queryByRole("textbox", { name: /^Address \(slug\)/ });
    const kind = screen.getByRole("combobox", { name: "Kind" });
    expect(address()).toBeNull();
    fireEvent.change(kind, { target: { value: "2" } });
    expect(address()).toBeNull();
    fireEvent.change(kind, { target: { value: "1" } });
    expect(address()).not.toBeNull();
  });
});

describe("the source's panel", () => {
  it("holds the facts, creators, contents, rights, then the private text as the largest card, page text, notes and sources", () => {
    show(false);
    const cards = [...document.querySelectorAll("#record-panel [data-section]")].map((card) => card.getAttribute("data-section"));
    expect(cards).toEqual(["fields", "names", "creators", "contents", "rights", "text", "page-text", "notes", "sources", "read-only"]);
    const rows = (name: RegExp) => Number((screen.getByRole("textbox", { name }) as HTMLTextAreaElement).getAttribute("rows"));
    expect(rows(/^Stored text/)).toBeGreaterThan(rows(/^Page text/));
  });

  it("keeps every field of the old editor", () => {
    show(false);
    for (const name of ["Title", /^Key/, /^Year/, "License code", "License URL", "Rights holder", "Credit line", "Source URL", /^Stored text/, /^Page text/]) {
      expect(screen.getByRole("textbox", { name })).toBeTruthy();
    }
    expect(screen.getByRole("combobox", { name: "Kind" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Who sees this source" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add an other name" })).toBeTruthy();
    expect(screen.getByText("Sources of the source as a whole")).toBeTruthy();
  });
});

/** The items of a row's ⋯ menu, read by opening and closing it. */
function menuOf(name: string): string[] {
  const button = screen.getByRole("button", { name: `More for ${name}` });
  fireEvent.click(button);
  const items = screen.getAllByRole("menuitem").map((item) => item.textContent ?? "");
  fireEvent.click(button);
  return items;
}
