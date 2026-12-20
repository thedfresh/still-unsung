import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HomePills } from "@/components/ui/home/home-pills";
import { FoundShows } from "@/components/ui/show/found-shows";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { listHref } from "@/lib/lists/address";
import { NO_BROWSER_FILTER, packFlags, withBrowserFilter, type ShowFlags } from "@/lib/shows/show-filters";
import { PLAIN_SHOW_LIST, SHOWS_LIST } from "@/lib/shows/show-list";
import { island } from "@/public-server/stubs/island";
import { prerender, serverPage, startIsland, watchPageLoads } from "@/public-server/browser/island-test-page";
import { pageLoads } from "@/public-server/browser/page-address";

// The home page's pill row and the search page's found shows as islands of the plain server
// (HSA-613): drawn whole with no script, then hydrated from their JSON props with no hydration
// error. A home pill opens /shows with the filter as a page load; the found shows narrow in place,
// with no page load. The island code reads the plain-browser router parts and link, as
// `npm run build:public` builds it. All names are invented.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

watchPageLoads();

const FLAGS: ShowFlags[] = [
  { id: 1, year: 1980, group: "robert-hunter", kind: "other", spoken: false, rec: true, setlist: true },
  { id: 2, year: 1980, group: "comfort", kind: "other", spoken: false, rec: false, setlist: true },
  { id: 3, year: 1981, group: "robert-hunter", kind: "other", spoken: false, rec: false, setlist: false },
];
const SPAN = { first: 1980, last: 1981 };

describe("the home page's pill row island", () => {
  it("starts with no hydration error; Has a recording opens /shows with the filter as a page load", async () => {
    const Island = island("home-pills", HomePills);
    await serverPage(() => prerender(<Island packed={packFlags(FLAGS)} span={SPAN} />), "home-pills", "/");
    expect(screen.getByRole("status").textContent).toBe("3 shows");
    await startIsland("home-pills", HomePills);
    fireEvent.click(screen.getByRole("button", { name: "Has a recording" }));
    expect(pageLoads.assign).toHaveBeenCalledWith(listHref(SHOWS_LIST, withBrowserFilter(PLAIN_SHOW_LIST, { ...NO_BROWSER_FILTER, rec: true })));
    expect(vi.mocked(pageLoads.assign).mock.calls[0][0]).toMatch(/^\/shows\?/);
  });

  it("opens /shows with the span at once when a year picker changes, with no Done (HSA-618)", async () => {
    const Island = island("home-pills", HomePills);
    await serverPage(() => prerender(<Island packed={packFlags(FLAGS)} span={SPAN} />), "home-pills", "/");
    await startIsland("home-pills", HomePills);
    fireEvent.change(screen.getByLabelText("To year"), { target: { value: "1980" } });
    expect(pageLoads.assign).toHaveBeenCalledWith("/shows?date=1980--1980");
  });
});

function row(id: number): ShowRow {
  return { id, href: `/shows/invented-${id}`, date: `198${id === 3 ? 1 : 0}-0${id}-01`, time: null, place: `Hall ${id}`, kind: null, status: null, dateDoubt: null, band: "Invented Band", theme: "band-robert-hunter" };
}

const shownLinks = () => [...document.querySelectorAll('main a[href^="/shows/invented-"]')].map((link) => link.getAttribute("href"));

describe("the search page's found shows island", () => {
  it("holds every found show's link with no script", async () => {
    const Island = island("found-shows", FoundShows);
    await serverPage(() => prerender(<Island rows={[row(1), row(2), row(3)]} packed={packFlags(FLAGS)} span={SPAN} />), "found-shows", "/search?q=1980");
    expect(shownLinks()).toEqual(["/shows/invented-1", "/shows/invented-2", "/shows/invented-3"]);
  });

  it("starts with no hydration error and narrows the rows in place, with no page load", async () => {
    const Island = island("found-shows", FoundShows);
    await serverPage(() => prerender(<Island rows={[row(1), row(2), row(3)]} packed={packFlags(FLAGS)} span={SPAN} />), "found-shows", "/search?q=1980");
    await startIsland("found-shows", FoundShows);
    fireEvent.click(screen.getByRole("button", { name: "Has a setlist" }));
    expect(shownLinks()).toEqual(["/shows/invented-1", "/shows/invented-2"]);
    expect(screen.getByRole("status").textContent).toBe("2 of 3 shows");
    fireEvent.click(screen.getByRole("link", { name: "Clear filters" }));
    expect(shownLinks()).toHaveLength(3);
    expect(pageLoads.assign).not.toHaveBeenCalled();
    expect(pageLoads.replace).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?q=1980");
  });
});
