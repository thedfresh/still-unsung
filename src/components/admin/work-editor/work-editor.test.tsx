import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import "@/components/admin/editor-edge-mocks";
import { WorkEditor } from "@/components/admin/work-editor/work-editor";
import type { IndexSteps } from "@/lib/data/index-steps";
import type { WorkEditData } from "@/lib/works/edit-types";

// HSA-437, HSA-404, HSA-472: the work editor tells its frame what the page reads: the pills, the
// neighbours, the public page and the sections. It replaces the browser tests of the work's header.
// The counts behind the pills are in `tests/db/counting.test.ts`; the save is in
// `tests/db/work-editor.test.ts`.

afterEach(cleanup);
beforeAll(() => {
  // jsdom has no native dialog: History opens in the shared modal.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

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
    performances: [],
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
    fireEvent.click(screen.getByRole("button", { name: "The work" }));
    fireEvent.change(screen.getByRole("textbox", { name: /^Title/ }), { target: { value: "Invented Song, Changed" } });
    expect(screen.getByRole("link", { name: "Next → song: Invented Later" }).getAttribute("aria-disabled")).toBe("true");
  });

  it("has the Lyrics side of the switch, and no jump bar", () => {
    show();
    expect(within(screen.getByRole("navigation", { name: "Work or lyrics" })).getByRole("link", { name: "Lyrics" }).getAttribute("href")).toBe("/admin/works/12/lyrics");
    expect(screen.queryByRole("navigation", { name: "Sections of this record" })).toBeNull();
  });
});

describe("the groups of a work (HSA-517)", () => {
  const groups = () => screen.getAllByRole("button", { expanded: false }).filter((button) => button.closest("[data-record-group]") && button.parentElement?.tagName === "H2");

  it("start closed, each as its title and a one-line summary", () => {
    show({ draft: { ...data().draft, credits: [{ key: "c1", id: 1, rev: 1, removed: false, personId: 5, personLabel: "Robert Hunter", roleId: 1, versionId: null, passageId: null, kind: "AS_CREDITED", certainty: "CONFIRMED" }] } });
    expect(groups().map((button) => button.textContent?.replace(/^[▸▾]/, ""))).toEqual([
      "The work",
      "Written for",
      "When and where it was written",
      "Other names",
      "Credits",
      "Default singers",
      "Appears on",
      "Every performance",
      "Page text and visibility",
      "Notes and mentions",
      "Outside IDs",
      "Facts kept elsewhere",
    ]);
    expect(screen.getByText("Invented Song · Song")).toBeTruthy();
    expect(screen.getByText("Credits: Robert Hunter")).toBeTruthy();
    expect(screen.getByText("Page text: none · public")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: /^Title/ })).toBeNull();
  });

  it("opens a group on a click, and keeps several open, each label left of its box", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "The work" }));
    fireEvent.click(screen.getByRole("button", { name: "Other names" }));
    expect(screen.getByRole("button", { name: "The work" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Other names" }).getAttribute("aria-expanded")).toBe("true");
    const title = screen.getByRole("textbox", { name: "Title" });
    // A fact line: the label is a `<label for>` in the column left of the box, not round it.
    expect(title.closest("label")).toBeNull();
  });

  it("opens History from the ⋯ menu, as a box of the past changes with Undo", () => {
    show({ changes: [{ changesetId: 41, when: "2026-12-01", summary: "Title changed", action: "changed" }] });
    fireEvent.click(screen.getByRole("button", { name: "More for this work" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "History" }));
    const box = screen.getByRole("dialog", { name: "History of this work" });
    expect(within(box).getByText(/Title changed/)).toBeTruthy();
    expect(within(box).getByRole("link", { name: /^Undo ?change 41$/ }).getAttribute("href")).toBe("/admin/changes/41/undo");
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
