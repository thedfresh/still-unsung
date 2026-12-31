import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { prerenderToNodeStream } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FilteredCards, type FilteredCardsBase } from "@/components/ui/show/filtered-cards";
import { NO_LINK_FILTERS } from "@/lib/shows/link-filters";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { hydrateIslands } from "@/public-server/browser/hydrate";
import { pageLoads, useAddressPath, useAddressQuery, useGoTo } from "@/public-server/browser/page-address";
import { inRequest } from "@/public-server/request-context";
import { island } from "@/public-server/stubs/island";

// The plain server's islands in the browser (HSA-606): the plain-browser router parts, and the
// pill row's start from the HTML and the address the server drew it from. The island's code reads
// the router parts and links of the browser bundle, as `npm run build:public` builds it.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

const BUNDLE = "/_public/islands/filtered-cards.abc.js";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(pageLoads, "assign").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Show the address the router parts read, and go to `/shows/1980` on a click. */
function AddressProbe() {
  const query = useAddressQuery();
  const path = useAddressPath();
  const goTo = useGoTo();
  return (
    <button type="button" onClick={() => goTo("/shows/1980")}>
      {`${path}?${query.toString()}`}
    </button>
  );
}

describe("the plain-browser router parts", () => {
  it("read the address's path and query, follow Back and Forward on the page, and load another page", () => {
    window.history.replaceState(null, "", "/shows/1978?band=comfort");
    render(<AddressProbe />);
    const probe = screen.getByRole("button");
    expect(probe.textContent).toBe("/shows/1978?band=comfort");
    // Back to an entry of this page with another query: the island takes it.
    window.history.replaceState(null, "", "/shows/1978?rec=1");
    act(() => void window.dispatchEvent(new PopStateEvent("popstate")));
    expect(probe.textContent).toBe("/shows/1978?rec=1");
    // The show list writes its date span as the path (HSA-631): an entry of this page with another path is still this page.
    window.history.replaceState(null, "", "/shows/1977");
    act(() => void window.dispatchEvent(new PopStateEvent("popstate")));
    expect(probe.textContent).toBe("/shows/1977?");
    fireEvent.click(probe);
    expect(pageLoads.assign).toHaveBeenCalledWith("/shows/1980");
  });
});

/** Three invented shows in 1978 (by which facts they have), one in 1975 and one in 1980. */
const show = (id: number, year: number, rec: boolean, setlist: boolean): ShowFlags => ({ id, year, month: 5, day: id, group: "robert-hunter", kind: "other", spoken: false, rec, setlist });
const EVERY = [show(5, 1975, false, false), show(1, 1978, true, true), show(2, 1978, false, false), show(3, 1978, false, true), show(4, 1980, true, true)];
const GROUPS = [
  { key: "1975", ids: [5] },
  { key: "1978", ids: [1, 2, 3] },
  { key: "1980", ids: [4] },
];
const BASE: FilteredCardsBase = { flags: packFlags(EVERY), span: { first: 1975, last: 1980 }, groups: GROUPS, total: EVERY.length, links: NO_LINK_FILTERS };

/** The page as the plain server sends it from `address`: the island (its HTML, props and script), then every card. */
async function serverPage(address: string): Promise<void> {
  const Island = island("filtered-cards", FilteredCards);
  const url = new URL(`http://localhost${address}`);
  window.history.replaceState(null, "", address);
  const html = await inRequest(
    url,
    new Headers(),
    async () => {
      const { prelude } = await prerenderToNodeStream(<Island base={BASE} />);
      let text = "";
      for await (const chunk of prelude) text += chunk;
      return text;
    },
    { "filtered-cards": [BUNDLE] },
  );
  const sections = GROUPS.map((group) => `<section data-card-group="${group.key}">${group.ids.map((id) => `<article data-show-card="${id}"></article>`).join("")}</section>`).join("");
  document.body.innerHTML = `<main>${html}${sections}</main>`;
}

const bar = () => screen.getByRole("search", { name: "Find shows" });
const hiddenRules = () => document.querySelector("style")?.textContent ?? "";

describe("the pill row island at a date address (HSA-631)", () => {
  it("is drawn with no script: only the period's shows, its Dates pill, its props and its bundle", async () => {
    await serverPage("/shows/1978?setlist=1");
    const root = document.querySelector('[data-island="filtered-cards"]')!;
    expect(root.querySelector('[data-pill="dates"]')?.textContent).toBe("1978");
    // The ‹ › steps are the header's (HSA-672), not the row's.
    expect(within(root as HTMLElement).queryAllByRole("link", { name: /^(Before|After):/ })).toEqual([]);
    expect(JSON.parse(root.nextElementSibling?.textContent ?? "")).toEqual({ base: BASE });
    expect(document.querySelector('script[type="module"]')?.getAttribute("src")).toBe(BUNDLE);
    // The year's heading counts the shows left (HSA-671).
    expect(hiddenRules()).toBe(
      '[data-show-card="5"],[data-show-card="2"],[data-show-card="4"],[data-card-group="1975"],[data-card-group="1980"]{display:none!important}[data-count-of="1978"]>*{display:none!important}[data-count-of="1978"]::after{content:"2 shows"}',
    );
    expect(root.querySelector("[data-show-card]")).toBeNull();
  });

  it("starts from the address with no hydration error, then filters in place and writes the address", async () => {
    await serverPage("/shows/1978?setlist=1");
    const errors = vi.spyOn(console, "error");
    let started = 0;
    await act(async () => void (started = hydrateIslands("filtered-cards", FilteredCards)));
    expect(started).toBe(1);
    expect(errors).not.toHaveBeenCalled();
    expect(within(bar()).getByRole("button", { name: "Has a setlist" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("2 of 5 shows");
    fireEvent.click(within(bar()).getByRole("button", { name: "Has a recording" }));
    expect(screen.getByRole("status").textContent).toBe("1 of 5 shows");
    // The cards follow a frame later (HSA-618).
    act(() => vi.runAllTimers());
    expect(hiddenRules()).toBe(
      '[data-show-card="5"],[data-show-card="2"],[data-show-card="3"],[data-show-card="4"],[data-card-group="1975"],[data-card-group="1980"]{display:none!important}[data-count-of="1978"]>*{display:none!important}[data-count-of="1978"]::after{content:"1 show"}',
    );
    expect(window.location.pathname + window.location.search).toBe("/shows/1978?rec=1&setlist=1");
    expect(bar().querySelector('[data-pill="dates"]')?.textContent).toBe("1978");
    fireEvent.click(within(bar()).getByRole("link", { name: "Clear all" }));
    expect(screen.getByRole("status").textContent).toBe("5 shows");
    act(() => vi.runAllTimers());
    expect(document.querySelector("style")).toBeNull();
    expect(window.location.pathname + window.location.search).toBe("/shows");
  });

  it("filters a year and a span of years from the Dates picker in place, with no page load (HSA-672)", async () => {
    await serverPage("/shows/1978");
    await act(async () => void hydrateIslands("filtered-cards", FilteredCards));
    fireEvent.click(bar().querySelector('[data-pill="dates"]') as HTMLElement);
    const year = (one: number) => within(screen.getByRole("dialog", { name: "Dates" })).getByRole("button", { name: new RegExp(`^${one}, `) });
    fireEvent.click(year(1980));
    act(() => vi.runAllTimers());
    expect(window.location.pathname).toBe("/shows/1978-1980");
    expect(screen.getByRole("status").textContent).toBe("4 of 5 shows");
    fireEvent.click(year(1975));
    act(() => vi.runAllTimers());
    expect(window.location.pathname).toBe("/shows/1975");
    expect(screen.getByRole("status").textContent).toBe("1 of 5 shows");
    fireEvent.click(year(1975));
    act(() => vi.runAllTimers());
    expect(window.location.pathname).toBe("/shows");
    expect(pageLoads.assign).not.toHaveBeenCalled();
  });
});
