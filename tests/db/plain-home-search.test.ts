// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { todayMonthDay } from "@/lib/shows/show-list";
import { headFacts, mainHtml, pageDocument, withoutReactIds } from "../support/page-html";
import { expectNextAnswers, expectRouterRequestsForwarded, expectSameHead, islandScripts } from "../support/plain-record-pages";
import { seedShowList, type ShowListFixture } from "../support/public-show-list-seed";
import { resetDatabase } from "../support/reset-database";
import { query } from "../support/auth-fixtures";
import { addShow } from "../support/show-builder";

// The plain public server's home page and search page (HSA-613), against Next.js's, on invented
// shows: one on today's month and day, so "On this day" shows. The same HTML inside <main> and the
// same head; with no script every link and the search form are in the HTML; only the needed
// islands load; and the requests it leaves to Next.js. Next.js is the production build
// (`npm run build` first).

const YEAR = 1981;
const db = getPrisma();
let fixture: ShowListFixture;
let servers: PlainServers;
const plainPage = async (path: string) => pageDocument(await servers.html(servers.plainOrigin, path));

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedShowList({ year: YEAR, on: todayMonthDay() });
  // Three shows of the year before at the Hall: Testville has six, so its shows have a filter row.
  const [hall] = await query<{ id: number }>(`SELECT id FROM places WHERE slug = $1`, [fixture.slugs.hall]);
  for (const day of [1, 2, 3]) await addShow({ slug: `${YEAR - 1}-06-0${day}-${fixture.tag}`, year: YEAR - 1, month: 6, day, placeId: hall.id });
  await query(`UPDATE shows SET "eventName" = $1 WHERE slug = $2`, [`${fixture.names.testville} Jamboree`, fixture.shows[4]]);
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

/** The pages under test: the home page, the empty search, a name, a date and a search with no result. */
const paths = () => [
  "/",
  "/search",
  `/search?q=${encodeURIComponent(fixture.names.alpha)}`,
  `/search?q=${encodeURIComponent(fixture.names.testville)}`,
  `/search?q=${YEAR}-03-01`,
  `/search?q=${YEAR}`,
  `/search?q=${YEAR}-02-02`,
  "/search?q=nothing-matches-this",
];

describe("the plain server draws the home and search pages as Next.js does", () => {
  it("the same HTML inside <main>, apart from React's own ids", async () => {
    for (const path of paths()) {
      const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, path), servers.html(servers.plainOrigin, path)]);
      expect(fromPlain, path).not.toContain("/_next/");
      const nextMain = withoutReactIds(mainHtml(pageDocument(fromNext)));
      expect(nextMain.length, path).toBeGreaterThan(500);
      expect(withoutReactIds(mainHtml(pageDocument(fromPlain))), path).toBe(nextMain);
    }
  }, 120_000);

  it("the same title, description, canonical, robots, og: lines and JSON-LD", async () => {
    await expectSameHead(servers, paths());
    const robots = (lines: string[]) => lines.find((line) => line.startsWith("robots=")) ?? "";
    expect(robots(headFacts(await plainPage("/")).lines)).not.toContain("noindex");
    expect(robots(headFacts(await plainPage("/search?q=x")).lines)).toContain("noindex");
  }, 120_000);
});

describe("the welcome is the guide page `home`", () => {
  const welcomes = async () => {
    const pages = await Promise.all([servers.html(servers.next.origin, "/"), servers.html(servers.plainOrigin, "/")]);
    const [fromNext, fromPlain] = pages.map((html) => pageDocument(html));
    expect(withoutReactIds(mainHtml(fromPlain))).toBe(withoutReactIds(mainHtml(fromNext)));
    return fromPlain.querySelector("[data-hero-text]")!;
  };

  it("shows the plain first text while the page is missing, private or blank, then the page's own text; /guides/home forwards to the home page", async () => {
    const first = "every known date and setlist";
    const missing = await welcomes();
    expect(missing.textContent).toContain(first);
    expect([...missing.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"))).toEqual(["/contact", "/about"]);

    const { id } = await db.entity.create({ data: { kind: "GUIDE_PAGE", isPublic: false } });
    await db.guidePage.create({ data: { id, title: "Invented title", body: "Invented welcome.\n\nSee [the shows](/shows).", slug: "home" } });
    const hidden = await welcomes();
    expect(hidden.textContent).toContain(first);
    expect(hidden.textContent).not.toContain("Invented");

    await db.entity.update({ where: { id }, data: { isPublic: true } });
    const shown = await welcomes();
    expect([...shown.querySelectorAll("p")].map((p) => p.textContent)).toEqual(["Invented welcome.", "See the shows."]);
    expect(shown.textContent).not.toContain("Invented title");
    await expectNextAnswers(servers, [["/guides/home", 301]], "/");

    await db.guidePage.update({ where: { id }, data: { body: "  " } });
    expect((await welcomes()).textContent).toContain(first);
  }, 120_000);
});

describe("the home and search pages need no JavaScript", () => {
  it("the home page holds its shows, links and search form, and loads only the search box island of the site frame", async () => {
    const page = await plainPage("/");
    const main = page.querySelector("main")!;
    const hrefs = [...main.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    // Show 3 is on today's month and day: On this day links it, and the year bars link its year.
    expect(hrefs).toContain(`/shows/${fixture.shows[3]}`);
    expect(hrefs).toContain(`/shows/${YEAR}`);
    expect(main.querySelector("#on-this-day")).not.toBeNull();
    // The page has no search box, pill row or examples of its own: the header's box is the only one.
    expect(main.querySelector('form[role="search"]')).toBeNull();
    expect(main.textContent).not.toContain("For example:");
    // The newsletter form posts to its own service with no script.
    expect(main.querySelector('form[method="post"] input[name="email"]')).not.toBeNull();
    expect(new Set(islandKinds(page))).toEqual(new Set(["search-box"]));
    expect(page.documentElement.outerHTML).not.toContain("/_next/");
  }, 60_000);

  it("the search page holds its results, and loads only the islands it needs", async () => {
    const named = await plainPage(`/search?q=${encodeURIComponent(fixture.names.alpha)}`);
    const byName = named.querySelector("main")!;
    expect(byName.querySelector<HTMLInputElement>('form[role="search"] input[name="q"]')?.value).toBe(fixture.names.alpha);
    expect([...byName.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"))).toContain(`/songs/${fixture.slugs.alpha}`);
    expect(new Set(islandKinds(named))).toEqual(new Set(["search-box", "found-table"]));
    // The setlists mark the song that is the best match.
    expect(named.documentElement.outerHTML).toContain(`.card-set a[href="/songs/${fixture.slugs.alpha}"]`);
    const byDate = await plainPage(`/search?q=${YEAR}-03-01`);
    expect([...byDate.querySelectorAll("main a[href]")].map((a) => a.getAttribute("href"))).toContain(`/shows/${fixture.shows[2]}`);
    expect(new Set(islandKinds(byDate))).toEqual(new Set(["search-box"]));
    expect(new Set(islandKinds(await plainPage("/search")))).toEqual(new Set(["search-box"]));
    for (const secret of fixture.secret) expect(byDate.documentElement.outerHTML, secret).not.toContain(secret);
  }, 60_000);

  it("an event's shows are over the best match, and the best match's filter never hides them", async () => {
    const page = await plainPage(`/search?q=${encodeURIComponent(fixture.names.testville)}&song=${fixture.slugs.alpha}`);
    const main = page.querySelector("main")!;
    const headings = [...main.querySelectorAll("h1, h2, h3, h4")].map((heading) => Number(heading.tagName[1]));
    // No heading goes down more than one level, and the sections are all level 2.
    headings.slice(1).forEach((level, n) => expect(level - headings[n], headings.join(" ")).toBeLessThanOrEqual(1));
    const event = main.querySelector("#results-events")!.closest("section")!;
    expect(event.querySelector("h3")?.textContent).toBe(`${fixture.names.testville} Jamboree`);
    expect(event.querySelector(`a[href="/shows/${fixture.shows[4]}"]`)).not.toBeNull();
    // The filter hides rows by these marks: the best match's rows have them, the event's have none.
    const marks = "[data-show-card], [data-roll]";
    expect(event.querySelectorAll(marks)).toHaveLength(0);
    expect(main.querySelector("#results-best")!.closest("section")!.querySelectorAll(marks).length).toBeGreaterThan(0);
  }, 60_000);

  it("a year lists all its shows with their setlists and one link to the year's page, with no filter row", async () => {
    const main = (await plainPage(`/search?q=${YEAR}`)).querySelector("main")!;
    const hrefs = [...main.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    // Show 6 was canceled: it is in the list with its notice, and not in the count. Show 7 is private.
    for (const n of [1, 2, 3, 4, 5, 6] as const) expect(hrefs, `show ${n}`).toContain(`/shows/${fixture.shows[n]}`);
    expect(hrefs.filter((href) => href === `/shows/${YEAR}`)).toHaveLength(1);
    expect(main.querySelector("#results-date")?.parentElement?.textContent).toBe(`Shows in ${YEAR}5 shows`);
    expect(main.textContent).toContain("Canceled");
    expect(main.textContent).not.toContain("Full setlists on the");
    expect(main.querySelector('[aria-label="Find shows"]')).toBeNull();
    // The year's own page says the same number.
    expect((await plainPage(`/shows/${YEAR}`)).querySelector('main [role="status"]')?.textContent).toMatch(/^5 (of \d+ )?shows/);
  }, 60_000);

  it("a name search lists the records, then the best match's shows under the page's one filter row (HSA-678)", async () => {
    const main = (await plainPage(`/search?q=${encodeURIComponent(fixture.names.testville)}`)).querySelector("main")!;
    expect(main.querySelectorAll('[aria-label="Find shows"]')).toHaveLength(1);
    expect(main.querySelector("#results-places")?.closest("section")?.querySelector("tbody tr")?.textContent).toContain("Venue");
    expect(main.querySelector("#results-best")?.textContent).toContain(`${fixture.names.testville}`);
    const hrefs = [...main.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain(`/places/testville-${fixture.tag}`);
    expect(hrefs).toContain(`/shows/${fixture.shows[2]}`);
  }, 60_000);

  it("a day with no show says so in one line, with its year, and lists no shows", async () => {
    // February 2 has no show in the fixture; show 3 is on today's month and day.
    const main = (await plainPage(`/search?q=${YEAR}-02-02`)).querySelector("main")!;
    expect([...main.querySelectorAll('p[role="status"]')].map((p) => p.textContent)).toContain(`No show is known on this date. See all of ${YEAR}`);
    expect([...main.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"))).toContain(`/shows/${YEAR}`);
    expect(main.querySelector('[aria-label="Find shows"]')).toBeNull();
  }, 60_000);
});

describe("the requests the plain server leaves to Next.js", () => {
  it("draws / with any query and /search with q and its filter row's keys; another key on /search goes to Next.js", async () => {
    expect(await servers.answeredByPlain("/")).toBe(true);
    expect(await servers.answeredByPlain("/?utm_source=x")).toBe(true);
    expect(await servers.answeredByPlain("/search?q=alpha")).toBe(true);
    expect(await servers.answeredByPlain("/search?q=alpha&who=band%3Ax&setlist=1")).toBe(true);
    expect(await servers.answeredByPlain("/search?q=alpha&utm_source=x")).toBe(false);
    expect(await servers.answeredByPlain("/search?page=2")).toBe(false);
  }, 60_000);

  it("an RSC, _rsc or Next-Router request goes to Next.js; a session cookie changes nothing", async () => {
    await expectRouterRequestsForwarded(servers, ["/", "/search"]);
  }, 60_000);
});

/** The island kinds a page loads, from their bundles' addresses. */
function islandKinds(page: Document): string[] {
  return islandScripts(page)
    .filter((one) => one.startsWith("/_public/islands/"))
    .map((one) => one.replace(/^\/_public\/islands\/(.+)\.test\.js$/, "$1"));
}
