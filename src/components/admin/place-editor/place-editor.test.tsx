import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { edge } from "@/components/admin/editor-edge-mocks";
import { countLine } from "@/components/admin/show-editor/show-editor-screen";
import { PlaceEditor } from "@/components/admin/place-editor/place-editor";
import { shownPlaceName } from "@/lib/data/labels/shown-place-name";
import { placeNamesNote, SHOWN_NAME_MARK } from "@/lib/data/wording/places";
import type { PlaceDraft, PlaceEditData, PlaceNameRow } from "@/lib/places/edit-types";

// HSA-472, HSA-537: the place editor's list card, its names (their order, the mark on the name the
// site shows, the name a show uses) and the panel's cards. What the save writes is in
// `tests/db/place-source-editors.test.ts`; the list card's data in `tests/db/place-card.test.ts`.

Element.prototype.scrollIntoView = () => {};
afterEach(cleanup);

const name = (id: number, text: string, position: number): PlaceNameRow => ({ key: `name-${id}`, id, rev: 1, removed: false, name: text, position, notes: [], citations: [] });
const NAMES = ["Invented Hall", "Invented Arena", "Invented Dome"];

function data(): PlaceEditData {
  const draft: PlaceDraft = {
    fields: { pageText: "", publicMark: true, placeKindId: "", slug: "invented-dome" },
    notes: [],
    citations: [],
    externalIds: [],
    references: [],
    parentId: null,
    parentLabel: "",
    names: NAMES.map((text, index) => name(index + 1, text, index + 1)),
  };
  return {
    id: 50,
    rev: 1,
    name: "Invented Dome",
    publicHref: null,
    draft,
    kindChoices: [],
    chain: [],
    inside: [],
    namesUsed: [{ nameId: 1, shows: 2, unnamed: 0, firstYear: 1970, lastYear: 1972, outsideIds: 0, mentionedOn: [] }],
    privateNameIds: [],
    showCount: 2,
    showsHref: "/admin/shows?place=50",
    directCount: 2,
    directHref: "/admin/shows?place=50&direct=1",
    card: {
      kind: "Place · theatre · part of Invented Town, NJ",
      line: "Hunter played here at 1 show · 1970",
      groups: [
        {
          key: "shows",
          title: "Shows here",
          count: 1,
          listed: 2,
          rows: [
            { key: "here-7", label: "1970-03-17", detail: "Comfort", href: "/admin/shows/7" },
            { key: "here-8", label: "1972-05-01", detail: "Comfort", href: "/admin/shows/8", tag: "private" },
          ],
        },
        { key: "inside", title: "Places inside", count: 1, listed: 1, rows: [{ key: "inside-51", label: "Invented Annex", detail: "room", href: "/admin/places/51" }] },
      ],
    },
    linkSystems: [],
    referenceKinds: [],
    aspects: [],
    oldAddresses: [],
    backlinks: [],
    changes: [],
  } as PlaceEditData;
}

const show = () => render(<PlaceEditor data={data()} recent={[]} kept={null} />);
const spelling = (stored: string) => screen.getByRole("textbox", { name: `Spelling of the name "${stored}"` }) as HTMLInputElement;
const rowOf = (stored: string) => spelling(stored).closest("li")!;
/** The cite form in the right panel (HSA-539), named by the fact it cites. */
const citePanel = () => document.querySelector<HTMLElement>("[data-cite-panel]");
/** The names as they stand in the card, top to bottom. */
const order = () => [...document.querySelectorAll<HTMLInputElement>('[data-section="names"] input[type="text"], [data-section="names"] input:not([type])')].map((box) => box.value);
/** The items of a row's ⋯ menu, which is closed again afterwards. */
function menuOf(name: string): string[] {
  const button = screen.queryByRole("button", { name: `More for ${name}` });
  if (!button) return [];
  fireEvent.click(button);
  const items = screen.getAllByRole("menuitem").map((item) => item.textContent ?? "");
  fireEvent.click(button);
  return items;
}

describe("a place's list card", () => {
  it("reads the kind line and the count line, lists every show here with its tag, and the places inside", () => {
    show();
    const card = screen.getByRole("region", { name: "Place · theatre · part of Invented Town, NJ: Invented Dome" });
    expect(within(card).getByText("Hunter played here at 1 show · 1970")).toBeTruthy();
    const shows = within(within(card).getByRole("list", { name: "Shows here" })).getAllByRole("link");
    expect(shows.map((row) => row.getAttribute("href"))).toEqual(["/admin/shows/7", "/admin/shows/8"]);
    expect([...card.querySelectorAll("[data-tag]")].map((tag) => tag.textContent)).toEqual(["private"]);
    expect(within(card).getByRole("link", { name: /Invented Annex/ }).getAttribute("href")).toBe("/admin/places/51");
  });
});

describe("the names of a place", () => {
  it("opens the panel with the Names card, whose note says which name the site shows, from the order rule", () => {
    show();
    const cards = [...document.querySelectorAll("#record-panel [data-section]")].map((card) => card.getAttribute("data-section"));
    expect(cards[0]).toBe("names");
    const names = document.querySelector('[data-section="names"]') as HTMLElement;
    expect(within(names).getByText(placeNamesNote())).toBeTruthy();
    // The mark sits on the name the rule picks, and only there.
    const onSite = shownPlaceName(NAMES)!;
    expect(screen.getAllByText(SHOWN_NAME_MARK)).toHaveLength(1);
    expect(rowOf(onSite).textContent).toContain(SHOWN_NAME_MARK);
  });

  it("puts the mark on the latest public name: a private last name is passed over, as the site does (HSA-541)", () => {
    // The last name, "Invented Dome" (id 3), is private.
    render(<PlaceEditor data={{ ...data(), privateNameIds: [3] }} recent={[]} kept={null} />);
    expect(screen.getAllByText(SHOWN_NAME_MARK)).toHaveLength(1);
    expect(rowOf("Invented Arena").textContent).toContain(SHOWN_NAME_MARK);
    expect(rowOf("Invented Dome").textContent).not.toContain(SHOWN_NAME_MARK);
  });

  it("names each row by its name, never by its number, and keeps ↑ on the first and ↓ on the last waiting", () => {
    show();
    const button = (label: string) => screen.getByRole("button", { name: label }) as HTMLButtonElement;
    expect(button('Move up the name "Invented Hall"').disabled).toBe(true);
    expect(button('Move down the name "Invented Hall"').disabled).toBe(false);
    expect(button('Move down the name "Invented Dome"').disabled).toBe(true);
    expect(menuOf('the name "Invented Hall"')).toEqual(["Cite this row"]);
    expect(menuOf('the name "Invented Arena"')).toEqual(["Cite this row", "Delete"]);
  });

  it("moves a name with ↑ as one change: only the moved row turns green, and the mark follows the rule", () => {
    show();
    expect(countLine()).toBe("No unsaved changes");
    fireEvent.click(screen.getByRole("button", { name: 'Move up the name "Invented Dome"' }));
    expect(order()).toEqual(["Invented Hall", "Invented Dome", "Invented Arena"]);
    expect(countLine()).toBe("1 unsaved change");
    expect(rowOf("Invented Dome").getAttribute("data-change")).toBe("moved");
    expect(rowOf("Invented Arena").getAttribute("data-change")).toBeNull();
    expect(rowOf(shownPlaceName(order())!).textContent).toContain(SHOWN_NAME_MARK);
    // ↓ moves it back: the list is as saved, and no row is green.
    fireEvent.click(screen.getByRole("button", { name: 'Move down the name "Invented Dome"' }));
    expect(order()).toEqual(NAMES);
    expect(document.querySelectorAll("li[data-change]")).toHaveLength(0);
    expect(countLine()).toBe("No unsaved changes");
  });

  it("opens the cite form of a name from Cite this row in the panel, in place of the cards, and Back brings them back (HSA-539)", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: 'More for the name "Invented Arena"' }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Cite this row" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(citePanel()!).toBeTruthy();
    // The panel's cards and its save bar are gone; the list card stays.
    expect(screen.queryByRole("heading", { name: "Names, in the order they show" })).toBeNull();
    expect(document.querySelector("[data-cite-panel]")?.closest("[hidden]")).toBeNull();
    expect(document.querySelector("[data-citing-hides]")?.hasAttribute("hidden")).toBe(true);
    expect(screen.getByRole("region", { name: /^Place · .*: Invented Dome$/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back to the place" }));
    expect(citePanel()).toBeNull();
    expect(screen.getByRole("heading", { name: "Names, in the order they show" })).toBeTruthy();
    expect(countLine()).toBe("No unsaved changes");
  });

  it("adds a citation from the panel as one unsaved change, and Cancel adds none (HSA-539)", async () => {
    edge.search.mockResolvedValue({ ok: true, data: [{ id: 4, label: "Invented Notebook", hint: null }] } as never);
    show();
    const cite = () => {
      fireEvent.click(screen.getByRole("button", { name: 'More for the name "Invented Arena"' }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Cite this row" }));
    };
    cite();
    fireEvent.click(screen.getByRole("button", { name: /^Cancel the new citation of / }));
    expect(screen.getByRole("heading", { name: "Names, in the order they show" })).toBeTruthy();
    expect(countLine()).toBe("No unsaved changes");
    cite();
    const form = citePanel()!;
    expect(within(form).getByText("The citation joins the place's unsaved changes")).toBeTruthy();
    // The form moves the focus to its heading a frame after it opens; wait for that, as a person does.
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    fireEvent.click(within(form).getByRole("button", { name: "Find source" }));
    fireEvent.change(within(form).getByRole("combobox", { name: "Search source by name" }), { target: { value: "Invented" } });
    fireEvent.click(await within(form).findByRole("option", { name: /Invented Notebook/ }));
    fireEvent.click(within(form).getByRole("button", { name: /^Add the citation of / }));
    expect(citePanel()).toBeNull();
    expect(screen.getByRole("heading", { name: "Names, in the order they show" })).toBeTruthy();
    expect(countLine()).toBe("1 unsaved change");
    edge.search.mockReset().mockResolvedValue({ ok: true, data: [] });
  });

  it("adds a new name at the end, called the new name; two new names get a word that tells them apart", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Add a name" }));
    expect(screen.getByRole("textbox", { name: /^Spelling of the new name\b/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add a name" }));
    expect(screen.getByRole("textbox", { name: /^Spelling of the new name no\. 1\b/ })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /^Spelling of the new name no\. 2\b/ })).toBeTruthy();
  });

  it("lists each stored name with its shows", () => {
    show();
    expect(screen.getByRole("link", { name: /Invented Hall: 2 shows/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Invented Arena: 0 shows/ })).toBeTruthy();
  });
});

describe("the place's panel", () => {
  it("keeps every field of the old editor: names, address, kind, inside, page text, public, notes, sources and outside IDs", () => {
    show();
    for (const field of [/^Address \(slug\)/, /^Page text/]) expect(screen.getByRole("textbox", { name: field })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Kind" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Who sees this place" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Find inside" })).toBeTruthy();
    expect(screen.getByText("Sources of the place as a whole")).toBeTruthy();
    expect(document.querySelector('[data-section="notes"]')).toBeTruthy();
    expect(document.querySelector('[data-section="shows-by-name"]')).toBeTruthy();
    expect(document.querySelector('[data-section="read-only"]')).toBeTruthy();
  });
});
