import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShowListPaneData } from "@/lib/data/shows/list-pane";
import { ShowListPane } from "./show-list-pane";

// HSA-439 and HSA-404, moved from browser tests (HSA-470): rows are links with no buttons, the
// open show's row is marked, and the two filters go to the address. What each filter keeps is
// tested in tests/db/admin-list-filters.test.ts. Invented data only.

const replace = vi.fn();
let address = "q=1980";
let pathname = "/admin/shows";
let data: ShowListPaneData | null = null;

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(address),
  useRouter: () => ({ replace, push: () => {}, refresh: () => {} }),
}));
vi.mock("@/components/admin/use-list-read", () => ({ useListRead: () => ({ data, failed: false }) }));
vi.mock("@/components/admin/deleted-line", () => ({ DeletedLine: () => null }));
vi.mock("@/components/admin/place-editor/switch-names-form", () => ({ SwitchNamesForm: () => null }));
vi.mock("next/link", () => ({ default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} /> }));

const row = (id: number, date: string) => ({ id, date, placeName: "Test Hall", band: null, showType: "Concert", setCount: 2, segmentCount: 9, placeId: null, bandId: null, publicHref: null });

beforeEach(() => {
  replace.mockReset();
  address = "q=1980";
  pathname = "/admin/shows";
  data = {
    list: { filters: { place: null, band: null, work: null, placeName: null }, rows: [row(1, "1980-01-01"), row(2, "1980-01-02"), row(3, "1980-01-03")], total: 3, page: 1, pageCount: 1 },
    switching: null,
    deleted: null,
  } as unknown as ShowListPaneData;
});
afterEach(cleanup);

describe("ShowListPane", () => {
  it("lists each show as one link to its editor that keeps the search, with no other buttons on the row", () => {
    render(<ShowListPane />);
    const links = screen.getAllByRole("listitem").map((item) => item.querySelector("a"));
    expect(links.map((a) => a?.getAttribute("href"))).toEqual(["/admin/shows/1?q=1980", "/admin/shows/2?q=1980", "/admin/shows/3?q=1980"]);
    expect(screen.queryByRole("link", { name: /^Edit show / })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Public page of show / })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("3 shows. Page 1 of 1.");
  });

  it("marks the row of the show that is open", () => {
    pathname = "/admin/shows/2";
    render(<ShowListPane />);
    expect(screen.getByRole("link", { name: /1980-01-02/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: /1980-01-01/ }).getAttribute("aria-current")).toBeNull();
  });

  it("puts the public mark and the status in the address, both kept, and on page 1", () => {
    address = "q=1980&page=3";
    render(<ShowListPane />);
    fireEvent.change(screen.getByRole("combobox", { name: "Public mark" }), { target: { value: "1" } });
    expect(replace).toHaveBeenLastCalledWith(expect.stringContaining("notPublic=1"), { scroll: false });
    fireEvent.change(screen.getByRole("combobox", { name: "Status" }), { target: { value: "CANCELED" } });
    const last = replace.mock.calls.at(-1)![0] as string;
    expect(last).toContain("notPublic=1");
    expect(last).toContain("status=CANCELED");
    expect(last).toContain("q=1980");
    expect(last).not.toContain("page=");
  });

  it("reads both filters from the address into the two boxes and into the row links", () => {
    address = "q=1980&notPublic=1&status=CANCELED";
    render(<ShowListPane />);
    expect((screen.getByRole("combobox", { name: "Public mark" }) as HTMLSelectElement).value).toBe("1");
    expect((screen.getByRole("combobox", { name: "Status" }) as HTMLSelectElement).value).toBe("CANCELED");
    const href = screen.getByRole("link", { name: /1980-01-01/ }).getAttribute("href")!;
    expect(href).toContain("notPublic=1");
    expect(href).toContain("status=CANCELED");
  });

  it("reads the status alone from the address, with the public mark on its default", () => {
    address = "q=1980&status=CANCELED";
    render(<ShowListPane />);
    expect((screen.getByRole("combobox", { name: "Status" }) as HTMLSelectElement).value).toBe("CANCELED");
    expect((screen.getByRole("combobox", { name: "Public mark" }) as HTMLSelectElement).value).toBe("");
  });
});
