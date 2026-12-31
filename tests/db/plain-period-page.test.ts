// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startOnTwoYears, stopTwoYears, type PlainServers, type TwoYears } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { headFacts, mainHtml, pageDocument } from "../support/page-html";
import { expectShowListIsland } from "../support/plain-record-pages";
import type { ShowListFixture, TimelineFacts } from "../support/public-show-list-seed";

// The date addresses (HSA-603, HSA-631) on the plain public server and on Next.js, on two invented
// years of shows: each address is the one show list, every card, with only its period's shows
// showing, with no script; its head follows the address; and the requests it leaves to Next.js.
// Next.js is the production build (`npm run build` first), as in plain-show-page.

/** The year of the main fixture, and a later year of shows, for the › step and the ranges. */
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

/**
 * The shows whose cards a reader sees with no script, as `<fixture>:<n>` in the page's order: the
 * server's style hides the rest (`hiddenCardsStyle`).
 */
function shownWithNoScript(page: Document): string[] {
  const style = [...page.querySelectorAll("main style")].map((one) => one.textContent ?? "").join("");
  const hidden = new Set([...style.matchAll(/\[data-show-card="(\d+)"\]/g)].map((match) => match[1]));
  const names = new Map<string, string>();
  for (const [label, one] of [["year", fixture], ["later", later]] as const) for (const [n, slug] of Object.entries(one.shows)) names.set(`/shows/${slug}`, `${label}:${n}`);
  return [...page.querySelectorAll("main [data-show-card]")]
    .filter((card) => !hidden.has(card.getAttribute("data-show-card") ?? ""))
    .map((card) => [...card.querySelectorAll("a[href]")].map((a) => names.get(a.getAttribute("href") ?? "")).find(Boolean) ?? "?");
}

const plainPage = async (path: string) => pageDocument(await html(servers.plainOrigin, path));

describe("each date address is the one list, showing only its shows with no script (HSA-631)", () => {
  it("sends every listed card at a year, a month, a day and a range; only the period's show", async () => {
    // Shows 1 to 5 of each year are listed; 6 is canceled and 7 is private. Show 1 is dated by its year only.
    const cases: [string, string[]][] = [
      [`/shows/${YEAR}`, ["year:1", "year:2", "year:3", "year:4", "year:5"]],
      [`/shows/${YEAR}-05`, ["year:3", "year:4"]],
      [`/shows/${YEAR}-05-20`, ["year:4"]],
      [`/shows/${YEAR}-${LATER}`, ["year:1", "year:2", "year:3", "year:4", "year:5", "later:1", "later:2", "later:3", "later:4", "later:5"]],
      [`/shows/${YEAR}-05--${YEAR}-07`, ["year:3", "year:4", "year:5"]],
      // Bands A and B are Ad Hoc; show 4's band C is a guest appearance; show 1 has no setlist.
      [`/shows/${YEAR}?setlist=1&band=ad-hoc`, ["year:2", "year:3", "year:5"]],
      [`/shows/${YEAR}?setlist=1`, ["year:2", "year:3", "year:4", "year:5"]],
      // A year with no show: the whole list, every card hidden.
      [`/shows/${YEAR + 1}`, []],
    ];
    for (const [path, shown] of cases) {
      const page = await plainPage(path);
      expect(page.querySelectorAll("main [data-show-card]"), path).toHaveLength(10);
      expect(shownWithNoScript(page), path).toEqual(shown);
    }
  }, 60_000);

  it("holds every card's setlist and notes, and nothing private", async () => {
    const page = await plainPage(`/shows/${YEAR}`);
    const text = page.querySelector("main")?.textContent ?? "";
    for (const words of [fixture.names.alpha, fixture.names.beta, fixture.names.gamma, fixture.names.bandA, fixture.names.hall, "† (partial)", "A fragment.", "1 (note 1)", later.names.bandA]) expect(text, words).toContain(words);
    for (const secret of [...fixture.secret, facts.secretAct, facts.secretNote]) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
  }, 60_000);

  it("draws ‹ › as plain links to the periods before and after, keeping the filters", async () => {
    const year = await plainPage(`/shows/${YEAR}?band=ad-hoc`);
    expect(year.querySelector('main a[rel="next"]')?.getAttribute("href")).toBe(`/shows/${LATER}?band=ad-hoc`);
    const laterYear = await plainPage(`/shows/${LATER}`);
    expect(laterYear.querySelector('main a[rel="prev"]')?.getAttribute("href")).toBe(`/shows/${YEAR}`);
    const month = await plainPage(`/shows/${YEAR}-05`);
    expect(month.querySelector('main a[rel="prev"]')?.getAttribute("href")).toBe(`/shows/${YEAR}-04`);
    expect(month.querySelector('main a[rel="next"]')?.getAttribute("href")).toBe(`/shows/${YEAR}-06`);
    // A range has no steps.
    expect((await plainPage(`/shows/${YEAR}-${LATER}`)).querySelector('main a[rel="next"]')).toBeNull();
  }, 60_000);
});

describe("the head follows the address (HSA-631)", () => {
  it("names the period in the title and the description, and is its own canonical address", async () => {
    const cases: [string, string, string][] = [
      [`/shows/${YEAR}`, `Shows in ${YEAR}`, `/shows/${YEAR}`],
      [`/shows/${YEAR}-05`, `Shows in May ${YEAR}`, `/shows/${YEAR}-05`],
      [`/shows/${YEAR}-05-20`, `Shows on May 20, ${YEAR}`, `/shows/${YEAR}-05-20`],
      [`/shows/${YEAR}-${LATER}?rec=1`, `Shows from ${YEAR} to ${LATER} with a recording`, `/shows/${YEAR}-${LATER}`],
    ];
    for (const [path, title, canonical] of cases) {
      const page = await plainPage(path);
      expect(page.title, path).toBe(`${title} – StillUnsung`);
      // "Shows in May 1981" → "in May 1981": the description names the same period, not the other filters.
      expect(page.querySelector('meta[name="description"]')?.getAttribute("content"), path).toContain(title.replace(/^Shows | with a recording$/g, ""));
      expect(new URL(page.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? "", "http://x").pathname, path).toBe(canonical);
    }
  }, 60_000);

  it("indexes a plain year only; a month, a day, a range and a filtered year are noindex", async () => {
    const robots = async (path: string) => (await plainPage(path)).querySelector('meta[name="robots"]')?.getAttribute("content") ?? "";
    expect(await robots(`/shows/${YEAR}`)).not.toContain("noindex");
    for (const path of [`/shows/${YEAR}-05`, `/shows/${YEAR}-05-13`, `/shows/${YEAR}-${LATER}`, `/shows/${YEAR}?rec=1`]) expect(await robots(path), path).toContain("noindex");
  }, 60_000);

  it("draws the same HTML inside <main> and the same head as Next.js", async () => {
    for (const path of [`/shows/${YEAR}`, `/shows/${YEAR}?band=ad-hoc`, `/shows/${YEAR}-05`, `/shows/${YEAR}-05-13`, `/shows/${YEAR}-${LATER}`]) {
      const [fromNext, fromPlain] = await Promise.all([html(servers.next.origin, path), html(servers.plainOrigin, path)]);
      expect(fromPlain, path).not.toContain("/_next/");
      const nextPage = pageDocument(fromNext);
      const plain = pageDocument(fromPlain);
      expect(mainHtml(plain), path).toBe(mainHtml(nextPage));
      expect(headFacts(plain), path).toEqual(headFacts(nextPage));
    }
  }, 60_000);
});

describe("the date address's one island (HSA-606)", () => {
  it("sends the pill row as the show list's island: its HTML, its props as JSON, and one module script; the cards stay outside it", async () => {
    const page = await plainPage(`/shows/${YEAR}?setlist=1`);
    const island = expectShowListIsland(page);
    // The server drew the row with the address's filter, as the browser starts it.
    expect(island.querySelector('button[aria-pressed="true"]')?.textContent).toBe("Has a setlist");
    expect(island.querySelector('[role="status"]')?.textContent).toBe("4 of 10 shows");
    // Its breadcrumb JSON-LD: Shows, then the period.
    const crumbs = [...page.querySelectorAll('main script[type="application/ld+json"]')].map((one) => one.textContent ?? "").join("");
    expect(crumbs).toContain('"name":"Shows"');
    expect(crumbs).toContain(`"name":"${YEAR}"`);
  }, 60_000);
});

describe("the plain server leaves these requests to Next.js", () => {
  it("draws a year, a month, a day and a range itself, with any query", async () => {
    for (const path of [`/shows/${YEAR}`, `/shows/${YEAR}-05`, `/shows/${YEAR}-05-13`, `/shows/${YEAR}-${LATER}`, `/shows/${YEAR}-05--${YEAR}-08`, `/shows/${YEAR}?band=x&page=2`]) {
      expect(await servers.answeredByPlain(path), path).toBe(true);
    }
  }, 60_000);

  it("forwards what Next.js answers with a redirect or a 404", async () => {
    for (const path of [
      // The old period addresses: a 301 to /shows/<period>.
      `/${YEAR}`,
      `/${YEAR}-05`,
      `/years/${YEAR}`,
      // Another way to write a period: a 301 to its own address (HSA-631).
      `/shows/${YEAR}--${LATER}`,
      `/shows/${YEAR}--${YEAR}`,
      // Not a date: a 404.
      `/shows/${YEAR}-5`,
      `/shows/${LATER}-${YEAR}`,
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
