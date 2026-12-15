import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import "@/components/admin/editor-edge-mocks";
import { PersonEditor } from "@/components/admin/person-editor/person-editor";
import type { PersonEditData } from "@/lib/people/edit-types";

// HSA-536: a person's list card (the main role, the role line, the groups) and the panel that opens
// with the page text. The list card's data is in `tests/db/role-groups.test.ts`.

Element.prototype.scrollIntoView = () => {};
// jsdom has no native dialog: the modal opens it with showModal and closes it with close.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  this.removeAttribute("open");
};

afterEach(cleanup);

const showRow = (id: number, date: string, place: string) => ({ key: `recorded-${id}`, label: date, detail: place, href: `/admin/shows/${id}` });

function data(over: Partial<PersonEditData> = {}): PersonEditData {
  return {
    id: 40,
    rev: 1,
    name: "Invented Taper",
    isHunter: false,
    draft: {
      fields: { name: "Invented Taper", firstName: "", lastName: "", key: "invented-taper", slug: "invented-taper", email: "", pageText: "", publicMark: true },
      otherNames: [],
      instruments: [],
      notes: [],
      citations: [],
      externalIds: [],
      references: [],
    },
    instrumentChoices: [],
    bands: [],
    appearances: [],
    creditedIn: [],
    roles: {
      kind: "Person · taper",
      line: "Recorded 3 shows · 1978–1985 · no page text yet",
      groups: [
        {
          key: "recorded",
          title: "Recorded",
          count: 3,
          listed: 4,
          rows: [showRow(1, "1978-03-11", "Invented Club"), showRow(2, "1978-03-17", "Invented Theatre"), { ...showRow(4, "1980-01-01", "Invented Barn"), tag: "private" }, showRow(3, "1985-06", "Place not known")],
        },
        { key: "lineup", title: "Played in the lineup", count: 0, listed: 0, rows: [] },
        { key: "named", title: "Named in notes or page text", count: 0, listed: 0, rows: [] },
        { key: "credited", title: "Credited on a song", count: 0, listed: 0, rows: [] },
      ],
    },
    publicHref: null,
    linkSystems: [],
    referenceKinds: [],
    aspects: [],
    oldAddresses: [],
    backlinks: [],
    changes: [],
    ...over,
  } as PersonEditData;
}

const show = (over: Partial<PersonEditData> = {}) => render(<PersonEditor data={data(over)} recent={[]} kept={null} />);
const pageText = () => screen.getByRole("textbox", { name: /^Page text/ }) as HTMLTextAreaElement;

describe("a person's list card", () => {
  it("reads 'Person · taper' and the role line, and says none for an empty role", () => {
    show();
    const card = screen.getByRole("region", { name: "Person · taper: Invented Taper" });
    expect(within(card).getByText("Recorded 3 shows · 1978–1985 · no page text yet")).toBeTruthy();
    const strips = [...card.querySelectorAll("[data-role-group]")].map((group) => [group.querySelector("h2")?.textContent, group.querySelector("[data-role-count]")?.textContent]);
    expect(strips).toEqual([
      ["Recorded", "3 counted · 4 listed"],
      ["Played in the lineup", "none"],
      ["Named in notes or page text", "none"],
      ["Credited on a song", "none"],
    ]);
    const rows = within(within(card).getByRole("list", { name: "Recorded" })).getAllByRole("link");
    expect(rows.map((row) => row.getAttribute("href"))).toEqual(["/admin/shows/1", "/admin/shows/2", "/admin/shows/4", "/admin/shows/3"]);
    // The show the count leaves out is listed, with its tag.
    expect([...card.querySelectorAll("[data-tag]")].map((tag) => tag.textContent)).toEqual(["private"]);
    expect(rows[2].querySelector("[data-tag]")).toBeTruthy();
  });
});

describe("the person's panel", () => {
  it("opens with the page text card, then the Names, Notes and Sources cards side by side", () => {
    show();
    const cards = [...document.querySelectorAll("#record-panel [data-section]")].map((card) => card.getAttribute("data-section"));
    expect(cards.slice(0, 4)).toEqual(["page-text", "names", "notes", "sources"]);
    expect(document.querySelector('[data-section="page-text"]')?.getAttribute("data-card")).toBe("notes");
  });

  it("says who sees the person in the page text strip, and changes it there", () => {
    show();
    const choice = screen.getByRole("combobox", { name: "Who sees this person" }) as HTMLSelectElement;
    expect(choice.value).toBe("public");
    fireEvent.change(choice, { target: { value: "private" } });
    expect(choice.value).toBe("private");
  });

  it("puts bold round the selected words with the toolbar, and shows the preview", () => {
    show();
    fireEvent.change(pageText(), { target: { value: "A taper of note." } });
    pageText().setSelectionRange(2, 7);
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    expect(pageText().value).toBe("A **taper** of note.");
    pageText().setSelectionRange(0, 1);
    fireEvent.click(screen.getByRole("button", { name: "Italic" }));
    expect(pageText().value).toBe("_A_ **taper** of note.");
    const preview = screen.getByRole("button", { name: "Preview" });
    fireEvent.click(preview);
    expect(preview.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("region", { name: "Preview of page text" }).className).not.toContain("hidden");
  });

  it("adds a long text where the cursor was, from 'Paste long text'", () => {
    show();
    fireEvent.change(pageText(), { target: { value: "Start. End." } });
    pageText().setSelectionRange(7, 7);
    fireEvent.click(screen.getByRole("button", { name: "Paste long text" }));
    const dialog = screen.getByRole("dialog", { name: "Paste long text" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: /Long text to add to the page text/ }), { target: { value: "A long middle. " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add the text" }));
    expect(screen.queryByRole("dialog", { name: "Paste long text" })).toBeNull();
    expect(pageText().value).toBe("Start. A long middle. End.");
  });

  it("keeps every field of the old editor: names, key, address, email, instruments, notes, sources and outside IDs", () => {
    show();
    for (const name of ["Name", "First name", "Last name", /^Key/, /^Address \(slug\)/, /^Email \(private\)/]) expect(screen.getByRole("textbox", { name })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add an other name" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Instruments" })).toBeTruthy();
    expect(screen.getByText("Sources of the person as a whole")).toBeTruthy();
    expect(within(document.querySelector('[data-section="notes"]') as HTMLElement).getAllByRole("button").length).toBeGreaterThan(0);
  });
});
