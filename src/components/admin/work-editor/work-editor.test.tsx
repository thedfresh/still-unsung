import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import "@/components/admin/editor-edge-mocks";
import { WORK_SECTIONS, WorkEditor } from "@/components/admin/work-editor/work-editor";
import type { IndexSteps } from "@/lib/data/index-steps";
import type { WorkEditData } from "@/lib/works/edit-types";

// HSA-437, HSA-404, HSA-472: the work editor tells its frame what the page reads: the pills, the
// neighbours, the public page and the sections. It replaces the browser tests of the work's header.
// The counts behind the pills are in `tests/db/counting.test.ts`; the save is in
// `tests/db/work-editor.test.ts`.

afterEach(cleanup);

function data(over: Partial<WorkEditData> = {}): WorkEditData {
  return {
    id: 12,
    rev: 1,
    title: "Invented Song",
    draft: {
      fields: {
        pageText: "",
        publicMark: true,
        title: "Invented Song",
        titleStatus: "KNOWN",
        workKindId: 1,
        traditional: false,
        defaultDelivery: "",
        writtenForBandId: null,
        writtenForBandLabel: "",
        writtenForPersonId: null,
        writtenForPersonLabel: "",
        writtenForCertainty: "CONFIRMED",
        date: { year: "", month: "", day: "", endYear: "", endMonth: "", endDay: "", asWritten: "", certainty: "CONFIRMED" },
        placeWrittenId: null,
        placeWrittenLabel: "",
        timeWritten: "",
        displayVersionId: null,
      },
      names: [],
      credits: [],
      singers: [],
      appearances: [],
      notes: [],
      citations: [],
      externalIds: [],
      references: [],
    },
    suiteStructure: null,
    suiteParts: [],
    partOf: [],
    playedAtShows: 1,
    playedAtHref: "/admin/shows?work=12",
    publicHref: "/songs/invented-song",
    versions: [],
    creditVersions: [],
    creditPassages: [],
    workKinds: [{ id: 1, label: "Song" }],
    creditRoles: [],
    linkSystems: [],
    referenceKinds: [],
    aspects: [],
    oldAddresses: [],
    backlinks: [],
    changes: [],
    ...over,
  } as WorkEditData;
}

const STEPS: IndexSteps = { previous: { href: "/admin/works/11", label: "Invented Earlier" }, next: { href: "/admin/works/13", label: "Invented Later" } };
const show = (over: Partial<WorkEditData> = {}, steps = STEPS) => render(<WorkEditor data={data(over)} recent={[]} kept={null} steps={steps} />);
const pills = () => within(screen.getByRole("list", { name: "Facts" })).getAllByRole("listitem").map((item) => item.textContent);

describe("the header of a work", () => {
  it("names the kind, the work, and the pill of the shows that played it: a public work has no Public pill", () => {
    show();
    expect(screen.getByText("Work · Song")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Invented Song");
    expect(pills()).toEqual(["Played at 1 show"]);
  });

  it("says Private for a work readers do not see, and counts shows in the plural", () => {
    show({ playedAtShows: 0, publicHref: null, draft: { ...data().draft, fields: { ...data().draft.fields, publicMark: false } } });
    expect(pills()).toEqual(["Private", "Played at 0 shows"]);
  });

  it("links the songs before and after in the index the page gives", () => {
    show();
    const nav = screen.getByRole("navigation", { name: "Songs in this list" });
    expect(within(nav).getByRole("link", { name: "← Previous song: Invented Earlier" }).getAttribute("href")).toBe("/admin/works/11");
    expect(within(nav).getByRole("link", { name: "Next → song: Invented Later" }).getAttribute("href")).toBe("/admin/works/13");
  });

  it("says so at the first and the last song", () => {
    show({}, { previous: null, next: null });
    expect(screen.getByText("No earlier song: this is the first.")).toBeTruthy();
    expect(screen.getByText("No later song: this is the last.")).toBeTruthy();
  });

  it("makes the neighbour links wait once a field changes", () => {
    show();
    fireEvent.change(screen.getByRole("textbox", { name: /^Title/ }), { target: { value: "Invented Song, Changed" } });
    expect(screen.getByRole("link", { name: "Next → song: Invented Later" }).getAttribute("aria-disabled")).toBe("true");
  });

  it("has the Lyrics side of the switch, and a jump link to each section of the cards", () => {
    show();
    expect(within(screen.getByRole("navigation", { name: "Work or lyrics" })).getByRole("link", { name: "Lyrics" }).getAttribute("href")).toBe("/admin/works/12/lyrics");
    const jump = within(screen.getByRole("navigation", { name: "Sections of this record" })).getAllByRole("link");
    expect(jump.map((link) => link.getAttribute("href"))).toEqual(WORK_SECTIONS.map((section) => `#${section.id}`));
    expect(jump.length).toBeGreaterThanOrEqual(10);
  });

  it("holds Public page in the ⋯ menu only when readers see the work", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "More for this work" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Cite the whole work…", "Public page", "History", "Copy reference", "Merge into another work…", "Delete this work…"]);
    cleanup();
    show({ publicHref: null });
    fireEvent.click(screen.getByRole("button", { name: "More for this work" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).not.toContain("Public page");
  });
});
