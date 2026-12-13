import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EntityIndex } from "@/components/admin/catalogue/entity-index";
import { LIVE_WAIT_MS } from "@/components/ui/list/live-form";
import type { EntityKind, ListPaneData, ListPaneRow } from "@/lib/entity-lists";

// HSA-435, HSA-472, HSA-502: the full-width index of a catalogue kind. It reads its page from the
// list route (fetch is the edge here) and builds the filter bar, the rows, the empty line and the
// deleted line from that page and the address. These tests replace the browser tests of the same lines.

let search = "";
const replace = vi.fn();
const scrolled: string[] = [];
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/bands",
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
  render(<EntityIndex kind={kind} />);
  await screen.findByText(/Page \d+ of \d+\./);
}
const row = (over: Partial<ListPaneRow>): ListPaneRow => ({ id: 1, name: "Invented Row", detail: null, shows: null, tags: [], ...over });
const sortChoices = () => within(screen.getByRole("combobox", { name: "Sort by" })).getAllByRole("option").map((option) => option.textContent);

beforeEach(() => {
  search = "";
  fetched.length = 0;
  scrolled.length = 0;
  replace.mockClear();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.id);
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the sort choices", () => {
  it("offer Most shows on Places only", async () => {
    await show("places", page());
    expect(sortChoices()).toEqual(["Name, A to Z", "Name, Z to A", "Recently changed", "Most shows"]);
    cleanup();
    for (const kind of ["works", "people", "bands", "sources"] as const) {
      await show(kind, page());
      expect(sortChoices(), kind).toEqual(["Name, A to Z", "Name, Z to A", "Recently changed"]);
      cleanup();
    }
  });
});

describe("the Public filter (HSA-502)", () => {
  it("reads the address into its box and into the list read, and keeps it in the row links", async () => {
    search = "notPublic=1&q=Invented";
    await show("bands", page({ total: 1, rows: [row({ id: 4, name: "Invented Hidden Band", tags: [{ word: "not public", tone: "notpublic" }] })] }));
    expect((screen.getByRole("combobox", { name: "Public" }) as HTMLSelectElement).value).toBe("1");
    expect(new URL(fetched[0], "http://test").searchParams.get("notPublic")).toBe("1");
    const link = screen.getByRole("link", { name: "Invented Hidden Band" });
    expect(link.getAttribute("href")).toBe("/admin/bands/4?notPublic=1&q=Invented");
    expect(within(link.closest("li")!).getByText("not public")).toBeTruthy();
  });

  it("puts a choice in the address at once", async () => {
    await show("bands", page());
    fireEvent.change(screen.getByRole("combobox", { name: "Public" }), { target: { value: "1" } });
    expect(replace).toHaveBeenLastCalledWith("/admin/bands?notPublic=1", { scroll: false });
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

  it("is scrolled to and marked when the address names it as the record last opened", async () => {
    search = "q=Invented&at=2";
    await show("bands", page({ total: 2, rows: [row({ id: 1, name: "Invented One" }), row({ id: 2, name: "Invented Two" })] }));
    await waitFor(() => expect(scrolled).toEqual(["row-2"]));
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Invented Two" }));
    expect(screen.getByRole("link", { name: "Invented Two" }).closest("li")!.className).toContain("outline-ink");
    // The read of the list never gets `at`: it is the index's own.
    expect(fetched[0]).not.toContain("at=");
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
  it("shows with the Undo of that change", async () => {
    search = "deleted=7";
    await show("bands", page({ deleted: { changesetId: 7, name: "the band Invented Gone", goes: ["the band"], undone: false } }));
    expect(fetched[0]).toContain("deleted=7");
    const undo = screen.getByRole("link", { name: "Undo the delete of the band Invented Gone" });
    expect(undo.getAttribute("href")).toBe("/admin/changes/7/undo");
  });
});

describe("the search", () => {
  it("goes to the address at the index, and is kept for the browser session", async () => {
    search = "q=Invented";
    await show("bands", page({ rows: [row({})], total: 1 }));
    const box = screen.getByRole("searchbox", { name: "Search by name" });
    fireEvent.change(box, { target: { value: "Invented Two" } });
    await waitFor(() => expect(replace).toHaveBeenCalled(), { timeout: LIVE_WAIT_MS * 4 });
    expect(replace.mock.calls[0][0]).toBe("/admin/bands?q=Invented+Two");
    expect(sessionStorage.getItem("admin-list:/admin/bands")).toBe("q=Invented+Two");
  });

  it("puts the stored search back in the address when the index opens with none", async () => {
    sessionStorage.setItem("admin-list:/admin/bands", "q=Invented+Two");
    await show("bands", page());
    expect(replace).toHaveBeenCalledWith("/admin/bands?q=Invented+Two", { scroll: false });
  });

  it("does not use the stored search of another index", async () => {
    sessionStorage.setItem("admin-list:/admin/people", "q=Elsewhere");
    await show("bands", page());
    expect(replace).not.toHaveBeenCalled();
  });
});
