import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EntityListPane } from "@/components/admin/catalogue/entity-list-pane";
import { LIVE_WAIT_MS } from "@/components/ui/list/live-form";
import type { EntityKind, ListPaneData, ListPaneRow } from "@/lib/entity-lists";

// HSA-435, HSA-472: the list pane beside a catalogue record. It reads its page from the list route
// (fetch is the edge here) and builds the sort choices, the rows, the empty line and the deleted
// line from that page and the address. These tests replace the browser tests of the same lines.

let pathname = "/admin/bands";
let search = "";
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ replace }),
}));

const fetched: string[] = [];
function page(over: Partial<ListPaneData> = {}): ListPaneData {
  return { rows: [], total: 0, page: 1, pageCount: 1, types: null, deleted: null, ...over };
}
function serve(data: ListPaneData) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      fetched.push(url);
      return { ok: true, json: async () => data };
    }),
  );
}
async function show(kind: EntityKind, data: ListPaneData) {
  serve(data);
  render(<EntityListPane kind={kind} />);
  await screen.findByText(/Page \d+ of \d+\./);
}
const row = (over: Partial<ListPaneRow>): ListPaneRow => ({ id: 1, name: "Invented Row", detail: null, shows: null, ...over });
const sortChoices = () => within(screen.getByRole("combobox", { name: "Sort by" })).getAllByRole("option").map((option) => option.textContent);

beforeEach(() => {
  pathname = "/admin/bands";
  search = "";
  fetched.length = 0;
  replace.mockClear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the tabs", () => {
  it("mark the tab of the kind the pane lists, for each of the five kinds", async () => {
    const words = { works: "Works", people: "People", bands: "Bands", places: "Places", sources: "Sources" } as const;
    for (const kind of ["works", "people", "bands", "places", "sources"] as const) {
      pathname = `/admin/${kind}`;
      await show(kind, page());
      const tabs = within(screen.getByRole("navigation", { name: "Catalogue" })).getAllByRole("link");
      expect(tabs.filter((tab) => tab.getAttribute("aria-current") === "page").map((tab) => tab.textContent), kind).toEqual([words[kind]]);
      cleanup();
    }
  });
});

describe("the sort choices", () => {
  it("offer Most shows on Places only", async () => {
    pathname = "/admin/places";
    await show("places", page());
    expect(sortChoices()).toEqual(["Name, A to Z", "Name, Z to A", "Recently changed", "Most shows"]);
    cleanup();
    for (const kind of ["works", "people", "bands", "sources"] as const) {
      pathname = `/admin/${kind}`;
      await show(kind, page());
      expect(sortChoices(), kind).toEqual(["Name, A to Z", "Name, Z to A", "Recently changed"]);
      cleanup();
    }
  });
});

describe("a row", () => {
  it("shows its show count, also 0 shows, and the colour bar the page gives it", async () => {
    await show("bands", page({ total: 2, rows: [row({ id: 1, name: "Invented Quiet Band", shows: 0, stripe: "bar-invented" }), row({ id: 2, name: "Invented Busy Band", shows: 1 })] }));
    const quiet = screen.getByRole("link", { name: "Invented Quiet Band" }).closest("li")!;
    expect(within(quiet).getByText("0 shows")).toBeTruthy();
    expect(quiet.className).toContain("bar-invented");
    const busy = screen.getByRole("link", { name: "Invented Busy Band" }).closest("li")!;
    expect(within(busy).getByText("1 show")).toBeTruthy();
    expect(busy.className).not.toContain("bar-invented");
  });
});

describe("the empty line", () => {
  it("offers to make the searched name as a new band", async () => {
    search = "q=Invented%20Nobody";
    await show("bands", page());
    const link = screen.getByRole("link", { name: "Make it as a new band instead" });
    expect(link.getAttribute("href")).toBe("/admin/bands?new=1&name=Invented%20Nobody");
  });

  it("offers a new band with no name when nothing was searched", async () => {
    await show("bands", page());
    expect(screen.getByRole("link", { name: "Make it as a new band instead" }).getAttribute("href")).toBe("/admin/bands?new=1");
  });
});

describe("the deleted line", () => {
  it("shows at the top of the pane, after the tabs, with the Undo of that change", async () => {
    search = "deleted=7";
    await show("bands", page({ deleted: { changesetId: 7, name: "the band Invented Gone", goes: ["the band"], undone: false } }));
    expect(fetched[0]).toContain("deleted=7");
    const undo = screen.getByRole("link", { name: "Undo the delete of the band Invented Gone" });
    expect(undo.getAttribute("href")).toBe("/admin/changes/7/undo");
    const pane = screen.getByRole("navigation", { name: "Catalogue" }).parentElement!;
    const order = [...pane.children].map((child) => child.textContent ?? "");
    expect(order[0]).toContain("Works");
    expect(order[1]).toContain("Undo");
  });
});

describe("the search", () => {
  it("keeps the record page's own params in the address, and never stores them with the search", async () => {
    pathname = "/admin/bands/5";
    search = "new=1&q=Invented";
    await show("bands", page({ rows: [row({})], total: 1 }));
    // The read of the list never gets the record's own params.
    expect(fetched[0]).not.toContain("new=");
    const box = screen.getByRole("searchbox", { name: "Search by name" });
    fireEvent.change(box, { target: { value: "Invented Two" } });
    await waitFor(() => expect(replace).toHaveBeenCalled(), { timeout: LIVE_WAIT_MS * 4 });
    expect(replace.mock.calls[0][0]).toBe("/admin/bands/5?new=1&q=Invented+Two");
    // The store holds the search only, so Back to the Bands tab opens no new-record form.
    expect(sessionStorage.getItem("admin-list:/admin/bands")).toBe("q=Invented+Two");
  });

  it("puts the stored search back in the address when the tab opens with none", async () => {
    sessionStorage.setItem("admin-list:/admin/bands", "q=Invented+Two");
    await show("bands", page());
    expect(replace).toHaveBeenCalledWith("/admin/bands?q=Invented+Two", { scroll: false });
  });

  it("does not use the stored search of another tab", async () => {
    sessionStorage.setItem("admin-list:/admin/people", "q=Elsewhere");
    await show("bands", page());
    expect(replace).not.toHaveBeenCalled();
  });
});
