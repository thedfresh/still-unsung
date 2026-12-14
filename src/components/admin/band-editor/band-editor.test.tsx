import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { edge, openGroups } from "@/components/admin/editor-edge-mocks";
import { BandEditor } from "@/components/admin/band-editor/band-editor";
import type { BandEditData } from "@/lib/bands/edit-types";

// HSA-472: the band editor's members, and the checks under them. It replaces browser tests of the band
// editor. What the save writes and counts is in `tests/db/person-band-editors.test.ts` and
// `src/lib/bands/band-edits.test.ts`.

// The frame scrolls a refusal into view; jsdom has no layout.
Element.prototype.scrollIntoView = () => {};

afterEach(cleanup);

function data(over: Partial<BandEditData> = {}): BandEditData {
  return {
    id: 70,
    rev: 1,
    name: "Invented Band",
    publicHref: null,
    stripe: "band-guest-appearances band-stripe",
    draft: { fields: { pageText: "", publicMark: true, name: "Invented Band", displayName: "", isHunterBand: false }, members: [], notes: [], citations: [], externalIds: [], references: [] },
    instrumentChoices: [],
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
    linkSystems: [],
    referenceKinds: [],
    aspects: [],
    oldAddresses: [],
    backlinks: [],
    changes: [],
    ...over,
  } as BandEditData;
}

// The tests read the fields: every group opens first (HSA-517).
const show = (over: Partial<BandEditData> = {}) => {
  render(<BandEditor data={data(over)} recent={[]} kept={null} />);
  openGroups();
};

describe("the members of a band", () => {
  it("adds a member with a date and a sings box, and removes it again", () => {
    show();
    expect(screen.queryByRole("textbox", { name: "Year of member 1" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add a member" }));
    expect(screen.getByRole("textbox", { name: "Year of member 1" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Member 1 sings" })).toBeTruthy();
    expect(screen.getByText("No person yet")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "More for member 1" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.queryByRole("textbox", { name: "Year of member 1" })).toBeNull();
  });

  it("keeps the full date and the instruments behind the member's summary, and cites the membership from the mark by the line", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Add a member" }));
    expect(screen.queryByRole("textbox", { name: "Month of member 1" })).toBeNull();
    const more = screen.getByRole("button", { name: "Details of member 1" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("textbox", { name: "Month of member 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirmed, how sure: the date of member 1" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Instruments of member 1" })).toBeTruthy();
    // The cite mark is by the line, not behind the ⋯. A new member has no record yet, so its form asks for a save.
    fireEvent.click(screen.getByRole("button", { name: "Cite the whole of member 1" }));
    expect(screen.getByText("Save member 1 first: a citation hangs from a saved record.")).toBeTruthy();
  });

  it("refuses a member with no person, with a message, and sends nothing", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Add a member" }));
    fireEvent.click(screen.getByRole("button", { name: "Review and save" }));
    expect(screen.getByText("Every member needs a person.")).toBeTruthy();
    expect(edge.save).not.toHaveBeenCalled();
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
