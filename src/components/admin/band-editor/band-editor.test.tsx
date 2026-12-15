import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { edge } from "@/components/admin/editor-edge-mocks";
import { BandEditor } from "@/components/admin/band-editor/band-editor";
import type { BandEditData, MemberRow } from "@/lib/bands/edit-types";
import { NO_DATE } from "@/lib/records/edit-values";

// HSA-472, HSA-536: the band editor's list card, its members and the checks under them. It replaces
// browser tests of the band editor. What the save writes and counts is in
// `tests/db/person-band-editors.test.ts` and `src/lib/bands/band-edits.test.ts`; the list card's
// data in `tests/db/role-groups.test.ts`.

// The frame scrolls a refusal into view; jsdom has no layout.
Element.prototype.scrollIntoView = () => {};

afterEach(cleanup);

const showRow = (id: number, date: string, place: string) => ({ key: `shows-${id}`, label: date, detail: place, href: `/admin/shows/${id}` });

function data(over: Partial<BandEditData> = {}): BandEditData {
  return {
    id: 70,
    rev: 1,
    name: "Invented Band",
    publicHref: null,
    theme: "band-invented-theme",
    draft: { fields: { pageText: "", publicMark: true, name: "Invented Band", displayName: "", isHunterBand: true }, members: [], notes: [], citations: [], externalIds: [], references: [] },
    instrumentChoices: [
      { id: 1, label: "vocals" },
      { id: 2, label: "guitar" },
    ],
    showsHref: "/admin/shows?band=70",
    showCount: 2,
    worksWrittenFor: [],
    personInstruments: {},
    hunterId: null,
    shows: [],
    strip: null,
    outside: { count: 0, shows: [] },
    undated: [],
    showsByYear: [],
    roles: {
      kind: "Band · one of Hunter's bands",
      line: "2 shows · 1977–1978 · no page text yet",
      groups: [
        { key: "shows", title: "Shows", count: 2, listed: 2, rows: [showRow(8, "1977-02-18", "Invented Hall"), showRow(9, "1978-03-10", "Invented Club")] },
        { key: "named", title: "Named in notes or page text", count: 1, listed: 1, rows: [{ key: "named-4", label: "Invented Writer", detail: "Person", href: "/admin/people/4" }] },
      ],
    },
    linkSystems: [],
    referenceKinds: [],
    aspects: [],
    oldAddresses: [],
    backlinks: [],
    changes: [],
    ...over,
  } as BandEditData;
}

const hunter: MemberRow = {
  key: "member-1",
  id: 31,
  rev: 1,
  removed: false,
  personId: 5,
  personLabel: "Robert Hunter",
  date: { ...NO_DATE, year: "1977", endYear: "1978" },
  certainty: "CONFIRMED",
  sings: true,
  instruments: [
    { instrumentId: 1, id: 41 },
    { instrumentId: 2, id: 42 },
  ],
  citations: [],
};

const show = (over: Partial<BandEditData> = {}) => {
  render(<BandEditor data={data(over)} recent={[]} kept={null} />);
};

const withMember = () => {
  const base = data();
  show({ draft: { ...base.draft, members: [hunter] } });
};

describe("the band's list card", () => {
  it("says it is one of Hunter's bands under a header in the band's colour, with the role line", () => {
    show();
    const card = screen.getByRole("region", { name: "Band · one of Hunter's bands: Invented Band" });
    expect(card.className).toContain("band-invented-theme");
    expect(within(card).getByText("2 shows · 1977–1978 · no page text yet")).toBeTruthy();
  });

  it("lists the band's shows first, oldest first, each a link to the show, then where else it appears", () => {
    show();
    const groups = [...document.querySelectorAll("[data-role-group]")].map((group) => group.getAttribute("data-role-group"));
    expect(groups).toEqual(["shows", "named"]);
    const shows = within(screen.getByRole("list", { name: "Shows" })).getAllByRole("link");
    expect(shows.map((link) => link.textContent)).toEqual(["1977-02-18Invented Hall", "1978-03-10Invented Club"]);
    expect(shows[0].getAttribute("href")).toBe("/admin/shows/8");
  });
});

describe("the band's panel", () => {
  it("puts the page text after the members as the largest card, with the notes and sources beside each other under it", () => {
    show();
    const cards = [...document.querySelectorAll("#record-panel [data-section]")].map((card) => card.getAttribute("data-section"));
    expect(cards.slice(0, 6)).toEqual(["fields", "members", "over-time", "page-text", "notes", "sources"]);
    expect(document.querySelector('[data-section="page-text"]')?.className).toContain("col-span-2");
    expect(document.querySelector('[data-section="notes"]')?.className).not.toContain("col-span-2");
  });
});

describe("the members of a band", () => {
  it("adds a member, opens it by its line, and removes it again", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Add a member" }));
    // The name holds the line's words (label in name): "Details of the new member: the new member · …".
    const line = screen.getByRole("button", { name: /^Details of the new member: / });
    expect(line.textContent).toContain("the new member · dates not known");
    fireEvent.click(line);
    expect(screen.getByRole("textbox", { name: "Year the new member joined" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "the new member sings" })).toBeTruthy();
    expect(screen.getByText("No person yet")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "More for the new member" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.queryByRole("button", { name: /^Details of the new member: / })).toBeNull();
  });

  it("names a member by the person, and labels the opened fields with that name", () => {
    withMember();
    const line = screen.getByRole("button", { name: "Details of Robert Hunter: Robert Hunter · vocals, guitar · 1977–1978 · sings" });
    expect(line.textContent).toContain("Robert Hunter · vocals, guitar · 1977–1978 · sings");
    expect(screen.queryByRole("textbox", { name: "Year Robert Hunter joined" })).toBeNull();
    fireEvent.click(line);
    expect(line.getAttribute("aria-expanded")).toBe("true");
    expect((screen.getByRole("textbox", { name: "Year Robert Hunter joined" }) as HTMLInputElement).value).toBe("1977");
    expect((screen.getByRole("textbox", { name: "Year Robert Hunter left" }) as HTMLInputElement).value).toBe("1978");
    expect(screen.getByRole("group", { name: "When Robert Hunter joined" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "When Robert Hunter left" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /^Joined, as the source words it/ })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Plays" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirmed, how sure: the membership of Robert Hunter" })).toBeTruthy();
    // A changed field marks the row as changed, as every quick edit does.
    fireEvent.change(screen.getByRole("textbox", { name: "Year Robert Hunter left" }), { target: { value: "1979" } });
    expect(line.textContent).toContain("1977–1979");
    expect(document.querySelector('[data-change="changed"]')).toBeTruthy();
  });

  it("cites a saved membership from the mark on its line", () => {
    withMember();
    expect(screen.getByRole("button", { name: "Cite the whole of Robert Hunter" })).toBeTruthy();
  });

  it("refuses a member with no person, with a message, and sends nothing", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Add a member" }));
    fireEvent.click(screen.getByRole("button", { name: "Review and save" }));
    expect(screen.getByText("Every member needs a person.")).toBeTruthy();
    expect(edge.save).not.toHaveBeenCalled();
  });

  it("leaves no numbered member label in the band editor's code", () => {
    const folder = path.join(process.cwd(), "src/components/admin/band-editor");
    for (const file of readdirSync(folder).filter((name) => !name.includes(".test."))) {
      expect(readFileSync(path.join(folder, file), "utf8"), file).not.toMatch(/member \$\{|member \d/i);
    }
  });
});

describe("the checks under the members", () => {
  it("says every show has a member and every member has dates, when nothing is open", () => {
    show();
    expect(screen.getByText("No member has dates yet.")).toBeTruthy();
    expect(screen.getByText("Every show has a member whose dates reach it, and every member has dates.")).toBeTruthy();
  });

  it("lists the shows outside the members' dates, with a link to the list of all", () => {
    show({ outside: { count: 3, shows: [{ id: 9, label: "1975-06-01", href: "/admin/shows/9" }] } });
    expect(screen.getByText("3 shows of the band are outside every member's dates.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Show of 1975-06-01" }).getAttribute("href")).toBe("/admin/shows/9");
    expect(screen.getByRole("link", { name: "Open the list of all 2 shows of the band" }).getAttribute("href")).toBe("/admin/shows?band=70");
  });

  it("names a saved member who has no dates, and counts the shows by year", () => {
    show({ undated: ["Invented Drummer"], showsByYear: [{ year: 1975, count: 1 }, { year: null, count: 2 }] });
    expect(screen.getByText(/Invented Drummer/)).toBeTruthy();
    expect(screen.getByText("1975: 1 show")).toBeTruthy();
    expect(screen.getByText("Year not known: 2 shows")).toBeTruthy();
  });
});
