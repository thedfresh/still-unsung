import { afterEach, describe, expect, it, vi } from "vitest";
import { BAR_ID, formStartsPageLoad, startsPageLoad, watchLinks, type Click } from "@/public-server/browser/loading-bar";
import { pageLoads } from "@/public-server/browser/page-address";

// The loading bar of the plain public server (HSA-619): which clicks show it, and what it does.

const HERE = new URL("https://stillunsung.test/shows/1978");
const PLAIN: Click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
const link = (href: string, more: { target?: string; download?: boolean } = {}) => ({ href, target: more.target ?? "", download: more.download ?? false });

describe("which clicks show the bar", () => {
  it.each([
    ["another page of the site", "/shows/1979"],
    ["a full address on this site", "https://stillunsung.test/songs/invented-song"],
    ["the same page with a query", "/shows/1978?band=ad-hoc"],
    ["another page with a # part", "/shows/1979#songs"],
    ["this page again, with no # part", "/shows/1978"],
  ])("shows it for a plain click on %s", (_name, href) => {
    expect(startsPageLoad(PLAIN, link(href), HERE)).toBe(true);
  });

  it("shows it for a link that names this tab as its target", () => {
    expect(startsPageLoad(PLAIN, link("/shows/1979", { target: "_self" }), HERE)).toBe(true);
  });

  it.each([
    ["a middle click", { button: 1 }],
    ["a right click", { button: 2 }],
    ["Command held", { metaKey: true }],
    ["Control held", { ctrlKey: true }],
    ["Shift held", { shiftKey: true }],
    ["Alt held", { altKey: true }],
    ["a click a script already handled", { defaultPrevented: true }],
  ])("shows none for %s", (_name, change) => {
    expect(startsPageLoad({ ...PLAIN, ...change }, link("/shows/1979"), HERE)).toBe(false);
  });

  it.each([
    ["a link to another site", link("https://example.org/page")],
    ["a mail link", link("mailto:someone@example.org")],
    ["a link with a target", link("/shows/1979", { target: "_blank" })],
    ["a download", link("/files/list.csv", { download: true })],
    ["a # link inside this page", link("#notes")],
    ["a # link to this page by its full path", link("/shows/1978#notes")],
  ])("shows none for %s", (_name, clicked) => {
    expect(startsPageLoad(PLAIN, clicked, HERE)).toBe(false);
  });
});

describe("which forms show the bar", () => {
  const sent = { defaultPrevented: false };
  it("shows it for a form to this site in this tab", () => {
    expect(formStartsPageLoad(sent, { action: "/search", target: "" }, HERE)).toBe(true);
  });

  it("shows none for a form a script handles, to another site, or to another tab", () => {
    expect(formStartsPageLoad({ defaultPrevented: true }, { action: "/search", target: "" }, HERE)).toBe(false);
    expect(formStartsPageLoad(sent, { action: "https://example.org/subscribe", target: "" }, HERE)).toBe(false);
    expect(formStartsPageLoad(sent, { action: "/search", target: "_blank" }, HERE)).toBe(false);
  });
});

describe("the bar on the page", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
  });

  /** A page with links, watched; a click on a link never loads a page in jsdom. */
  function watchedPage(reduceMotion = false): void {
    window.history.replaceState(null, "", "/shows/1978");
    document.body.innerHTML = '<a href="/shows/1979"><span>1979</span></a><a href="#notes">Notes</a><a href="/x" id="handled">Handled</a>';
    Object.defineProperty(window, "matchMedia", { configurable: true, value: (query: string) => ({ matches: reduceMotion && query.includes("reduce") }) });
    watchLinks(window);
  }
  const bar = () => document.getElementById(BAR_ID);

  it("appears at once on a tap of a link to another page, never stops the move, and grows", () => {
    watchedPage();
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    document.querySelector("span")!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    const shown = bar()!;
    expect(shown.getAttribute("aria-hidden")).toBe("true");
    expect(shown.style.height).toBe("3px");
    expect(shown.style.background).toBe("var(--color-gold-darker)");
    expect(shown.style.transform).toBe("scaleX(0.9)");
    expect(shown.style.transition).toContain("transform");
  });

  it("is still and full width for a reader who asks for less motion", () => {
    watchedPage(true);
    document.querySelector("span")!.click();
    expect(bar()!.style.transform).toBe("none");
    expect(bar()!.style.transition).toBe("");
  });

  it("does not appear for a # link, or for a link a script handles", () => {
    watchedPage();
    document.querySelector<HTMLAnchorElement>('a[href="#notes"]')!.click();
    const handled = document.getElementById("handled")!;
    handled.addEventListener("click", (event) => event.preventDefault());
    handled.click();
    expect(bar()).toBeNull();
  });

  it("appears when a script loads a page: a suggestion of the search box", () => {
    watchedPage();
    // jsdom loads no page: a "#" address keeps it quiet, and the bar hears the same call.
    pageLoads.assign("#invented");
    expect(bar()).not.toBeNull();
  });

  it("appears when a form is sent: Enter in the search box", () => {
    watchedPage();
    document.body.insertAdjacentHTML("beforeend", '<form action="/search"></form>');
    document.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(bar()).not.toBeNull();
  });

  it("is one bar however many taps, and goes when the page comes back from the back and forward cache", () => {
    watchedPage();
    document.querySelector("span")!.click();
    document.querySelector("span")!.click();
    expect(document.querySelectorAll(`#${BAR_ID}`)).toHaveLength(1);
    window.dispatchEvent(new Event("pageshow"));
    expect(bar()).toBeNull();
  });
});
