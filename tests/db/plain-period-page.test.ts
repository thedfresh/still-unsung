// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_ISLANDS, PLAIN_LOADING_BAR, PLAIN_SHARED_CHUNK, startOnTwoYears, stopTwoYears, type PlainServers, type TwoYears } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { headFacts, mainHtml, pageDocument } from "../support/page-html";
import { headScripts } from "../support/plain-record-pages";
import type { ShowListFixture, TimelineFacts } from "../support/public-show-list-seed";

// The plain public server's year, month and day pages (HSA-603) against Next.js's, on two invented
// years of shows: the same HTML inside <main>, the same head, one island (the pill row, HSA-606)
// and no other script, and the requests it leaves to Next.js. Next.js is the production build (`npm run build` first), as in plain-show-page.

/** The year of the main fixture, and a later year of shows, for the › step. */
const YEAR = 1981;
const LATER = 1983;
let data: TwoYears;
let fixture: ShowListFixture;
let later: ShowListFixture;
let facts: TimelineFacts;
let servers: PlainServers;
const html = (origin: string, path: string) => servers.html(origin, path);

beforeAll(async () => {
  data = await startOnTwoYears(YEAR, LATER);
  ({ fixture, later, facts, servers } = data);
}, 120_000);

afterAll(() => stopTwoYears(data));

/** The pages to compare: a year, a month and a day, plain and with filters in the address. */
const PAGES = [
  `/shows/${YEAR}`,
  `/shows/${YEAR}?band=ad-hoc`,
  `/shows/${YEAR}?setlist=1&recording=1`,
  `/shows/${YEAR}-05`,
  `/shows/${YEAR}-05-13`,
  // A year with no show.
  `/shows/${YEAR + 1}`,
];

describe("the plain server draws the year, month and day pages as Next.js does", () => {
  it.each(PAGES)("%s: the same HTML inside <main>, and the same head", async (path) => {
    const [fromNext, fromPlain] = await Promise.all([html(servers.next.origin, path), html(servers.plainOrigin, path)]);
    // The plain page is its own, not Next.js's passed through.
    expect(fromPlain).not.toContain("/_next/");
    const nextPage = pageDocument(fromNext);
    const plainPage = pageDocument(fromPlain);
    const nextMain = mainHtml(nextPage);
    expect(nextMain).toContain("Shows in ");
    expect(mainHtml(plainPage)).toBe(nextMain);
    const nextHead = headFacts(nextPage);
    expect(nextHead.title).toContain("StillUnsung");
    expect(nextHead.jsonLd.length).toBeGreaterThanOrEqual(1);
    expect(headFacts(plainPage)).toEqual(nextHead);
  }, 60_000);

  it("indexes the year page; a month and a day are noindex", async () => {
    const robots = async (path: string) => pageDocument(await html(servers.plainOrigin, path)).querySelector('meta[name="robots"]')?.getAttribute("content") ?? "";
    expect(await robots(`/shows/${YEAR}`)).not.toContain("noindex");
    for (const path of [`/shows/${YEAR}-05`, `/shows/${YEAR}-05-13`]) expect(await robots(path), path).toContain("noindex");
  }, 60_000);
});

describe("the plain period page's one island (HSA-606)", () => {
  it("sends the pill row as an island: its HTML, its props as JSON, and one module script; the cards stay outside it", async () => {
    const page = pageDocument(await html(servers.plainOrigin, `/shows/${YEAR}?setlist=1`));
    const scripts = [...page.querySelectorAll('body script:not([type="application/ld+json"]), body link[rel="modulepreload"], body link[as="script"]')];
    // The header search box (HSA-607) comes first; then the pill row.
    expect(scripts.map((one) => one.getAttribute("type") ?? one.tagName)).toEqual(["application/json", "module", "application/json", "module"]);
    expect(scripts[1].getAttribute("src")).toBe(PLAIN_ISLANDS["search-box"]);
    expect(scripts[3].getAttribute("src")).toBe(PLAIN_ISLANDS["filtered-period"]);
    // The head preloads every file of both bundles, the shared one once, and loads the loading bar (HSA-619).
    expect(headScripts(page)).toEqual({ preloads: [PLAIN_ISLANDS["search-box"], PLAIN_SHARED_CHUNK, PLAIN_ISLANDS["filtered-period"]], scripts: [PLAIN_LOADING_BAR] });
    const island = page.querySelector('main [data-island="filtered-period"]')!;
    expect(island.querySelector('[role="search"]')).not.toBeNull();
    // The server drew the row with the address's filter, as the browser starts it.
    expect(island.querySelector('button[aria-pressed="true"]')?.textContent).toBe("Has a setlist");
    expect(island.querySelector("[data-show-card]")).toBeNull();
    const props = JSON.parse(island.nextElementSibling?.textContent ?? "") as { base: { path: string; groups: unknown[] } };
    expect(props.base.path).toBe(`/shows/${YEAR}`);
    expect(page.querySelectorAll("main [data-show-card]")).toHaveLength(5);
  }, 60_000);
});

describe("the plain period page needs no JavaScript", () => {
  it("holds every card, its setlist and its notes in the HTML", async () => {
    const page = pageDocument(await html(servers.plainOrigin, `/shows/${YEAR}`));
    const main = page.querySelector("main")!;
    // Shows 1 to 5 are listed; 6 is canceled and 7 is private.
    expect(main.querySelectorAll("[data-show-card]")).toHaveLength(5);
    const text = main.textContent ?? "";
    for (const words of [fixture.names.alpha, fixture.names.beta, fixture.names.gamma, fixture.names.bandA, fixture.names.hall, "Partial.", "A fragment."]) expect(text, words).toContain(words);
    // A card's note marks, with the notes under its setlist.
    expect(text).toContain("1 (note 1)");
    const hrefs = [...main.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    for (const n of [2, 3, 4, 5] as const) expect(hrefs, fixture.shows[n]).toContain(`/shows/${fixture.shows[n]}`);
    for (const secret of [...fixture.secret, facts.secretAct, facts.secretNote]) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
  }, 60_000);

  it("‹ › are plain links to the pages before and after, and keep the filters", async () => {
    const year = pageDocument(await html(servers.plainOrigin, `/shows/${YEAR}?band=ad-hoc`));
    expect(year.querySelector('main a[rel="next"]')?.getAttribute("href")).toBe(`/shows/${LATER}?band=ad-hoc`);
    const laterYear = pageDocument(await html(servers.plainOrigin, `/shows/${LATER}`));
    expect(laterYear.querySelector('main a[rel="prev"]')?.getAttribute("href")).toBe(`/shows/${YEAR}`);
    expect(laterYear.querySelector("main")?.textContent).toContain(later.names.bandA);
    const month = pageDocument(await html(servers.plainOrigin, `/shows/${YEAR}-05`));
    expect(month.querySelector('main a[rel="prev"]')?.getAttribute("href")).toBe(`/shows/${YEAR}-04`);
    expect(month.querySelector('main a[rel="next"]')?.getAttribute("href")).toBe(`/shows/${YEAR}-06`);
    // Each step answers on the plain server.
    for (const path of [`/shows/${LATER}?band=ad-hoc`, `/shows/${YEAR}-04`, `/shows/${YEAR}-06`]) await html(servers.plainOrigin, path);
  }, 60_000);
});

describe("the plain server leaves these requests to Next.js", () => {
  it("draws a year, a month and a day itself, with any query", async () => {
    for (const path of [`/shows/${YEAR}`, `/shows/${YEAR}-05`, `/shows/${YEAR}-05-13`, `/shows/${YEAR}?band=x&page=2`]) {
      expect(await servers.answeredByPlain(path), path).toBe(true);
    }
  }, 60_000);

  it("forwards what Next.js answers with a redirect or a 404", async () => {
    for (const path of [
      // The old period addresses: a 301 to /shows/<period>.
      `/${YEAR}`,
      `/${YEAR}-05`,
      `/years/${YEAR}`,
      // Not one period's own text, a range, or not a date: a 404.
      `/shows/${YEAR}-5`,
      `/shows/${YEAR}--${LATER}`,
      `/shows/${YEAR}-13`,
      `/shows/${YEAR}-02-30`,
      "/shows/0042",
    ]) {
      expect(await servers.answeredByPlain(path), path).toBe(false);
    }
  }, 60_000);

  it("draws a signed-in request itself: the curator's parts are islands", async () => {
    const cookie = "authjs.session-token=invented-token";
    expect(await servers.answeredByPlain(`/shows/${YEAR}`, { Cookie: cookie })).toBe(true);
  });

  it("forwards a request from Next.js's client router unchanged (HSA-607)", async () => {
    for (const path of [`/shows/${YEAR}`, `/shows/${YEAR}-05`, `/shows/${YEAR}-05-13`]) {
      expect(await servers.answeredByPlain(`${path}?_rsc=abc12`), path).toBe(false);
      for (const [name, value] of [["rsc", "1"], ["next-router-state-tree", "%5B%5D"], ["next-router-prefetch", "1"], ["next-router-segment-prefetch", "/_tree"]]) {
        expect(await servers.answeredByPlain(path, { [name]: value }), `${path} ${name}`).toBe(false);
        expect(servers.lastForwarded()?.headers[name]).toBe(value);
      }
    }
  }, 60_000);
});
