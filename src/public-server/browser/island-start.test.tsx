import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { prerenderToNodeStream } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FilteredPeriod, type FilteredPeriodBase } from "@/components/ui/show/filtered-period";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { hydrateIslands } from "@/public-server/browser/hydrate";
import { pageLoads, useAddressQuery, useGoTo } from "@/public-server/browser/page-address";
import { inRequest } from "@/public-server/request-context";
import { island } from "@/public-server/stubs/island";

// The plain server's islands in the browser (HSA-606): the plain-browser router parts, and the
// pill row's start from the HTML and the address the server drew it from. The island's code reads
// the router parts and links of the browser bundle, as `npm run build:public` builds it.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

const BUNDLE = "/_public/islands/filtered-period.abc.js";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(pageLoads, "assign").mockImplementation(() => {});
  vi.spyOn(pageLoads, "reload").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Show the query the router parts read, and go to `/shows/1980` on a click. */
function AddressProbe() {
  const query = useAddressQuery();
  const goTo = useGoTo();
  return (
    <button type="button" onClick={() => goTo("/shows/1980")}>
      {query.toString()}
    </button>
  );
}

describe("the plain-browser router parts", () => {
  it("read the address's query, follow Back and Forward on the page, and load another page", () => {
    window.history.replaceState(null, "", "/shows/1978?band=comfort");
    render(<AddressProbe />);
    const probe = screen.getByRole("button");
    expect(probe.textContent).toBe("band=comfort");
    // Back to an entry of this page with another query: the island takes it.
    window.history.replaceState(null, "", "/shows/1978?rec=1");
    act(() => void window.dispatchEvent(new PopStateEvent("popstate")));
    expect(probe.textContent).toBe("rec=1");
    expect(pageLoads.reload).not.toHaveBeenCalled();
    // Back to another path: the browser loads that page.
    window.history.replaceState(null, "", "/shows/1977");
    act(() => void window.dispatchEvent(new PopStateEvent("popstate")));
    expect(pageLoads.reload).toHaveBeenCalledTimes(1);
    fireEvent.click(probe);
    expect(pageLoads.assign).toHaveBeenCalledWith("/shows/1980");
  });
});

/** Three invented shows in 1978 (by which facts they have) and one in 1980. */
const show = (id: number, year: number, rec: boolean, setlist: boolean): ShowFlags => ({ id, year, group: "robert-hunter", kind: "other", spoken: false, rec, setlist });
const EVERY = [show(1, 1978, true, true), show(2, 1978, false, false), show(3, 1978, false, true), show(4, 1980, true, true)];
const BASE: FilteredPeriodBase = {
  ...{ path: "/shows/1978", words: "1978", year: 1978, span: { first: 1975, last: 1980 } },
  ...{ before: { path: "/shows/1975", words: "1975" }, after: { path: "/shows/1980", words: "1980" } },
  ...{ flags: packFlags(EVERY.slice(0, 3)), every: packFlags(EVERY), groups: [{ key: "1978-5", ids: [1, 2, 3] }] },
};

/** The page as the plain server sends it from `address`: the island (its HTML, props and script), then the cards. */
async function serverPage(address: string): Promise<void> {
  const Island = island("filtered-period", FilteredPeriod);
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
    { "filtered-period": [BUNDLE] },
  );
  const cards = BASE.groups[0].ids.map((id) => `<article data-show-card="${id}"></article>`).join("");
  document.body.innerHTML = `<main>${html}<section data-card-group="1978-5">${cards}</section></main>`;
}

const bar = () => screen.getByRole("search", { name: "Find shows" });
const hiddenRules = () => document.querySelector("style")?.textContent ?? "";

describe("the pill row island", () => {
  it("is drawn with no script: its links, its props and its bundle", async () => {
    await serverPage("/shows/1978?setlist=1");
    const root = document.querySelector('[data-island="filtered-period"]')!;
    expect(within(root as HTMLElement).getByRole("link", { name: "After: 1980" }).getAttribute("href")).toBe("/shows/1980?setlist=1");
    expect(JSON.parse(root.nextElementSibling?.textContent ?? "")).toEqual({ base: BASE });
    expect(document.querySelector('script[type="module"]')?.getAttribute("src")).toBe(BUNDLE);
    expect(hiddenRules()).toBe('[data-show-card="2"]{display:none}');
    expect(root.querySelector("[data-show-card]")).toBeNull();
  });

  it("starts from the address with no hydration error, then filters at once and writes the address", async () => {
    await serverPage("/shows/1978?setlist=1");
    const errors = vi.spyOn(console, "error");
    let started = 0;
    await act(async () => void (started = hydrateIslands("filtered-period", FilteredPeriod)));
    expect(started).toBe(1);
    expect(errors).not.toHaveBeenCalled();
    expect(within(bar()).getByRole("button", { name: "Has a setlist" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("2 of 3 shows");
    fireEvent.click(within(bar()).getByRole("button", { name: "Has a recording" }));
    expect(screen.getByRole("status").textContent).toBe("1 of 3 shows");
    expect(hiddenRules()).toBe('[data-show-card="2"],[data-show-card="3"]{display:none}');
    act(() => vi.runAllTimers());
    expect(window.location.pathname + window.location.search).toBe("/shows/1978?rec=1&setlist=1");
    expect(within(bar()).getByRole("link", { name: "Before: 1975" }).getAttribute("href")).toBe("/shows/1975?rec=1&setlist=1");
    fireEvent.click(within(bar()).getByRole("button", { name: "Clear" }));
    expect(screen.getByRole("status").textContent).toBe("3 shows");
    expect(document.querySelector("style")).toBeNull();
  });

  it("goes to the shows page for a span of years", async () => {
    await serverPage("/shows/1978");
    await act(async () => void hydrateIslands("filtered-period", FilteredPeriod));
    fireEvent.click(within(bar()).getByRole("button", { name: /^1978/ }));
    const panel = screen.getByRole("dialog", { name: "Years" });
    fireEvent.change(within(panel).getByLabelText("To year"), { target: { value: "1980" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Show 1978–1980" }));
    expect(pageLoads.assign).toHaveBeenCalledWith("/shows?date=1978--1980");
  });
});
