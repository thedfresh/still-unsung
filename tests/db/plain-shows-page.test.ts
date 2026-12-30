// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startOnTwoYears, stopTwoYears, type TwoYears } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drawsInPlace } from "@/public-server/shows-route";
import { headFacts, pageDocument } from "../support/page-html";
import { expectShowListIsland } from "../support/plain-record-pages";

// The plain public server's shows page (HSA-608) on two invented years of shows: every listed
// show's full card, the same HTML per card as its year page, grouped by year; Next.js's head; one
// island (the pill row) besides the site header's search box; the filter of the address drawn by
// the server; and the requests it leaves to Next.js. Next.js is the production build
// (`npm run build` first), as in plain-period-page.

const YEAR = 1981;
const LATER = 1983;
let data: TwoYears;
let { fixture, later, facts, servers } = {} as TwoYears;
const plainPage = async (path: string) => pageDocument(await servers.html(servers.plainOrigin, path));
const cardIds = (page: Document) => [...page.querySelectorAll("main [data-show-card]")].map((card) => card.getAttribute("data-show-card"));

beforeAll(async () => {
  data = await startOnTwoYears(YEAR, LATER);
  ({ fixture, later, facts, servers } = data);
}, 120_000);

afterAll(() => stopTwoYears(data));

describe("the plain shows page draws every listed show's full card", () => {
  it("draws every card as each date address draws it (the one list, HSA-631), grouped by year, and no private or canceled show", async () => {
    const [shows, first, second] = await Promise.all([plainPage("/shows"), plainPage(`/shows/${YEAR}`), plainPage(`/shows/${LATER}-05`)]);
    // Shows 1 to 5 of each year are listed; 6 is canceled and 7 is private.
    expect(cardIds(shows)).toHaveLength(10);
    for (const page of [first, second]) {
      expect(cardIds(page)).toEqual(cardIds(shows));
      for (const card of page.querySelectorAll("main [data-show-card]")) {
        const id = card.getAttribute("data-show-card");
        expect(shows.querySelector(`main [data-show-card="${id}"]`)?.outerHTML, `show ${id}`).toBe(card.outerHTML);
      }
    }
    // The years are sections; their months (HSA-671) are plain blocks inside them.
    const sections = [...shows.querySelectorAll("main section[data-card-group]")];
    expect(sections.map((one) => one.getAttribute("data-card-group"))).toEqual([String(YEAR), String(LATER)]);
    expect(sections.map((one) => one.querySelector("h2 a")?.getAttribute("href"))).toEqual([`/shows/${YEAR}`, `/shows/${LATER}`]);
    const html = shows.documentElement.outerHTML;
    for (const n of [6, 7] as const) for (const one of [fixture, later]) expect(html).not.toContain(`/shows/${one.shows[n]}"`);
    for (const secret of [...fixture.secret, ...later.secret, facts.secretAct, facts.secretNote]) expect(html, secret).not.toContain(secret);
  }, 60_000);

  it("needs no JavaScript: every card, setlist and link is in the HTML", async () => {
    const main = (await plainPage("/shows")).querySelector("main")!;
    const text = main.textContent ?? "";
    for (const words of [fixture.names.alpha, fixture.names.beta, fixture.names.gamma, fixture.names.bandA, later.names.bandA, "† (partial)", "A fragment.", "1 (note 1)"]) expect(text, words).toContain(words);
    const hrefs = [...main.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    for (const n of [2, 3, 4, 5] as const) for (const one of [fixture, later]) expect(hrefs).toContain(`/shows/${one.shows[n]}`);
  }, 60_000);

  it("draws a filtered address with the style that hides the other cards, and its count", async () => {
    const page = await plainPage("/shows?band=ad-hoc&setlist=1");
    const island = page.querySelector('main [data-island="filtered-cards"]')!;
    const style = island.querySelector("style")?.textContent ?? "";
    // Every card is still in the HTML; the style hides those outside the filter.
    expect(cardIds(page)).toHaveLength(10);
    const hiddenCount = (style.match(/data-show-card/g) ?? []).length;
    const shownCount = 10 - hiddenCount;
    expect(island.querySelector('[role="status"]')?.textContent).toBe(shownCount === 0 ? "No show matches." : `${shownCount} of 10 shows`);
    expect(hiddenCount).toBeGreaterThan(0);
    // A span of years: the other year's cards and its section hide.
    const span = await plainPage(`/shows?date=${LATER}--${LATER + 2}`);
    const spanStyle = span.querySelector("main style")?.textContent ?? "";
    expect(spanStyle).toContain(`[data-card-group="${YEAR}"]`);
    expect(spanStyle).not.toContain(`[data-card-group="${LATER}"]`);
    expect(span.querySelector('main [role="status"]')?.textContent).toBe("5 of 10 shows");
  }, 60_000);

  it("sends the pill row as its one island, after the header's search box, and no Next.js file", async () => {
    const html = await servers.html(servers.plainOrigin, "/shows?rec=1");
    expect(html).not.toContain("/_next/");
    const island = expectShowListIsland(pageDocument(html));
    expect(island.querySelector('button[aria-pressed="true"]')?.textContent).toBe("Has a recording");
    // The browser gets facts, not content: the packed facts, the span and the sections' show ids.
    const props = JSON.parse(island.nextElementSibling?.textContent ?? "") as { base: { flags: string; span: unknown; groups: { key: string; ids: number[] }[] } };
    expect(Object.keys(props.base).sort()).toEqual(["flags", "groups", "span"]);
    expect(props.base.flags.split(" ")).toHaveLength(10);
    expect(props.base.groups.map((one) => one.key)).toEqual([String(YEAR), String(LATER)]);
  }, 60_000);
});

describe("the plain shows page's tinted header follows the address's filter (HSA-670)", () => {
  /** The header's title, breadcrumb and key facts. */
  const headerOf = (page: Document) => {
    const hero = page.querySelector("main [data-band-hero]")!;
    return {
      title: hero.querySelector("h1")?.textContent,
      crumb: hero.querySelector('nav[aria-label="Breadcrumb"]')?.textContent ?? null,
      facts: [...hero.querySelectorAll("[data-key-facts] > div")].map((item) => `${item.querySelector("dd")?.textContent} ${item.querySelector("dt")?.textContent}`),
    };
  };

  it("names the query's dates, as the date address does, and counts only their shows", async () => {
    const [query, address, whole] = await Promise.all([plainPage(`/shows?date=${YEAR}&rec=1`), plainPage(`/shows/${YEAR}?rec=1`), plainPage("/shows")]);
    expect(headerOf(query).title).toBe(String(YEAR));
    expect(headerOf(query).crumb).toBe(`Shows›${YEAR}`);
    expect(headerOf(query).facts[0]).toBe("5 Shows");
    // The same header as the year's own address, by the same rule (`showListHeading`).
    expect(headerOf(query)).toEqual(headerOf(address));
    expect(headerOf(whole).title).toBe("Shows");
    expect(headerOf(whole).crumb).toBeNull();
    expect(headerOf(whole).facts[0]).toBe("10 Shows");
    // The header is an island: in the browser it follows the pill row.
    expect(query.querySelector('main [data-island="list-hero"] [data-band-hero]')).not.toBeNull();
    // A day of any year names its day (HSA-672); a year has its steps in the header.
    const day = headerOf(await plainPage("/shows?on=05-13"));
    expect([day.title, day.crumb]).toEqual(["May 13", "Shows›May 13"]);
    expect(address.querySelector('main [data-band-hero] a[rel="next"]')?.getAttribute("href")).toBe(`/shows/${LATER}?rec=1`);
  }, 60_000);
});

describe("the plain shows page's head is Next.js's", () => {
  it.each(["/shows", "/shows?band=ad-hoc&setlist=1", `/shows?date=${YEAR}--${LATER}`, `/shows?date=${YEAR}&rec=1`, "/shows?on=05-13"])("%s", async (path) => {
    const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, path), servers.html(servers.plainOrigin, path)]);
    const nextHead = headFacts(pageDocument(fromNext));
    expect(nextHead.title).toContain("Shows");
    expect(headFacts(pageDocument(fromPlain))).toEqual(nextHead);
    const robots = nextHead.lines.find((line) => line.startsWith("robots="));
    if (path === "/shows") expect(robots ?? "").not.toContain("noindex");
    else expect(robots).toContain("noindex");
  }, 60_000);
});

describe("the plain shows page leaves these requests to Next.js", () => {
  it("draws the plain page and every filter the pills apply in place", async () => {
    for (const path of ["/shows", "/shows?band=comfort", "/shows?kind=studio&kind=interviews", "/shows?rec=1&setlist=1", `/shows?date=${YEAR}--${LATER}`, `/shows?date=${YEAR}&band=ad-hoc`, `/shows?from=${YEAR}`, "/shows?spoken=only", "/shows?utm_source=x", "/shows?fbclid=x&rec=1", "/shows?on=05-13"]) {
      expect(await servers.answeredByPlain(path), path).toBe(true);
    }
  }, 60_000);

  it("forwards a typed year, month or date with no other filter, and Next.js still redirects it", async () => {
    for (const date of [`${YEAR}`, `${YEAR}-05`, `${YEAR}-05-13`]) {
      expect(await servers.answeredByPlain(`/shows?date=${date}`), date).toBe(false);
      const response = await fetch(`${servers.plainOrigin}/shows?date=${date}`, { redirect: "manual" });
      await response.text();
      expect(response.status).toBe(307);
      expect(new URL(response.headers.get("location") ?? "", servers.plainOrigin).pathname).toBe(`/shows/${date}`);
    }
  }, 60_000);

  it("forwards page, a filter that chooses the shows, and a key the list does not read", async () => {
    for (const path of ["/shows?page=2", "/shows?page=1", "/shows?song=alpha", "/shows?who=jane", "/shows?place=testville", "/shows?on=13-45", "/shows?all=1", `/shows?date=${YEAR}-13`, "/shows?band=comfort&q=x"]) {
      expect(await servers.answeredByPlain(path), path).toBe(false);
    }
  }, 60_000);

  it("forwards a request from Next.js's client router unchanged; a signed-in request it draws itself", async () => {
    expect(await servers.answeredByPlain("/shows?_rsc=abc12")).toBe(false);
    for (const [name, value] of [["rsc", "1"], ["next-router-state-tree", "%5B%5D"], ["next-router-prefetch", "1"], ["next-router-segment-prefetch", "/_tree"]]) {
      expect(await servers.answeredByPlain("/shows", { [name]: value }), name).toBe(false);
      expect(servers.lastForwarded()?.headers[name]).toBe(value);
    }
    // The curator's parts are islands (HSA-607): a session cookie changes nothing here.
    expect(await servers.answeredByPlain("/shows", { Cookie: "authjs.session-token=invented-token" })).toBe(true);
  }, 60_000);

  it("reads only the list's own keys", () => {
    expect(drawsInPlace(new URLSearchParams("band=comfort&band=roadhog&kind=concerts&rec=0"))).toBe(true);
    expect(drawsInPlace(new URLSearchParams("date=1978--1980&setlist=1"))).toBe(true);
    // Every readable date is the pill row's date span (HSA-631), a range of months too.
    expect(drawsInPlace(new URLSearchParams("date=1978-05--1978-07"))).toBe(true);
    expect(drawsInPlace(new URLSearchParams("date=1978-13&rec=1"))).toBe(false);
    // A day of any year is the Dates pill's (HSA-672); a day the list cannot read is not.
    expect(drawsInPlace(new URLSearchParams("on=05-08&band=comfort"))).toBe(true);
    expect(drawsInPlace(new URLSearchParams("on=02-30"))).toBe(false);
    expect(drawsInPlace(new URLSearchParams("date=1978"))).toBe(false);
    expect(drawsInPlace(new URLSearchParams("q=x"))).toBe(false);
    // Tracking keys are ignored (HSA-614): the page is drawn as without them.
    expect(drawsInPlace(new URLSearchParams("fbclid=x"))).toBe(true);
    expect(drawsInPlace(new URLSearchParams("utm_source=x&band=comfort"))).toBe(true);
    expect(drawsInPlace(new URLSearchParams("utm_source=x&page=2"))).toBe(false);
  });
});
