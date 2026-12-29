// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_ISLANDS, startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { pageDocument } from "../support/page-html";
import {
  addOldAndGoneAddresses,
  drawnText,
  expectListAndRecordHead,
  expectNextAnswers,
  expectNoStandingText,
  expectRouterRequestsForwarded,
  expectSameHead,
  expectSameMain,
  islandScripts,
} from "../support/plain-record-pages";
import { seedPublicPlaces, type PublicPlaceFixture } from "../support/public-place-seed";
import { resetDatabase } from "../support/reset-database";
import { entity, listValue } from "../support/show-builder";

// The plain public server's place list and place page (HSA-610) against Next.js's, on invented
// places: a country, a region, a city with two venues, and a venue with no shows. The same HTML
// inside <main>, the same head, every row and link with no script, only the needed islands, and
// the requests it leaves to Next.js. Next.js is the production build (`npm run build` first).

const db = getPrisma();
let fixture: PublicPlaceFixture;
let servers: PlainServers;
let emptySlug: string;
const plainPage = async (path: string) => pageDocument(await servers.html(servers.plainOrigin, path));
const placePath = (slug: string) => `/places/${slug}`;

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedPublicPlaces();
  // A venue in the city with no show: it has a page, but no row in the list.
  emptySlug = `empty-hall-${fixture.tag}`;
  const city = await db.place.findFirstOrThrow({ where: { slug: fixture.slugs.city } });
  const empty = await entity("PLACE");
  await query(`INSERT INTO places (id, "placeKindId", "parentId", slug, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [empty, await listValue("place_kinds", "name", "hall"), city.id, emptySlug]);
  await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, 1, now())`, [await entity("PLACE_NAME"), empty, `Empty Hall ${fixture.tag}`]);
  // An old address of the hall, and one of a deleted place.
  const hall = await db.place.findFirstOrThrow({ where: { slug: fixture.slugs.hall } });
  await addOldAndGoneAddresses(db, { list: "/places", kind: "PLACE", entityId: hall.id, old: `old-hall-${fixture.tag}`, gone: `gone-${fixture.tag}` });
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

/** The pages compared: the list and a search, a venue, a town and a sort, a country, and a venue with no shows. */
const PATHS = () => [
  "/places",
  "/places?q=grand&sort=name&dir=asc",
  placePath(fixture.slugs.hall),
  placePath(fixture.slugs.city),
  `${placePath(fixture.slugs.city)}?sort=venue&dir=desc`,
  placePath(fixture.slugs.country),
  placePath(emptySlug),
];

describe("the plain server draws the place list and the place pages as Next.js does", () => {
  it("the same HTML inside <main>", async () => {
    await expectSameMain(servers, PATHS());
  }, 120_000);

  it("the same title, description, canonical, robots, og: lines and JSON-LD", async () => {
    await expectSameHead(servers, PATHS());
    await expectListAndRecordHead(servers, { list: "/places", search: "/places?q=grand", recordPath: placePath(fixture.slugs.hall) });
  }, 120_000);
});

describe("the plain place pages need no JavaScript", () => {
  it("the list holds every venue with a show as a row and a link, and its search is a plain GET form", async () => {
    const page = await plainPage("/places?q=basement");
    const main = page.querySelector("main")!;
    const hrefs = [...main.querySelectorAll("tbody a[href]")].map((a) => a.getAttribute("href"));
    for (const slug of [fixture.slugs.hall, fixture.slugs.club, fixture.slugs.city]) expect(hrefs, slug).toContain(placePath(slug));
    // A venue with no show and a private venue have no row.
    expect(hrefs).not.toContain(placePath(emptySlug));
    expect(hrefs).not.toContain(placePath(fixture.slugs.hidden));
    // The country heads its group, as a link.
    expect([...main.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"))).toContain(placePath(fixture.slugs.country));
    // The address's search is drawn by the server: the other rows are in the HTML, hidden.
    const shown = [...main.querySelectorAll("tbody tr:not([hidden])")].map((row) => row.textContent ?? "");
    expect(shown).toHaveLength(1);
    expect(shown[0]).toContain(fixture.names.club);
    const form = main.querySelector('form[action="/places"]');
    expect(form?.getAttribute("method")).toBe("get");
    expect((main.querySelector('input[name="q"]') as HTMLInputElement | null)?.value).toBe("basement");
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
  }, 60_000);

  it("a town page holds its venues and every show as links, and the table sorts by its no-script form", async () => {
    const page = await plainPage(placePath(fixture.slugs.city));
    const main = page.querySelector("main")!;
    const links = [...main.querySelectorAll("a[href]")].map((a) => a.getAttribute("href") ?? "");
    for (const slug of [fixture.slugs.hall, fixture.slugs.club]) expect(links, slug).toContain(placePath(slug));
    // A venue with no show is not one of the places inside.
    expect(links).not.toContain(placePath(emptySlug));
    const showLinks = [...main.querySelectorAll("#shows-section table a[href]")].map((a) => a.getAttribute("href") ?? "");
    for (const slug of Object.values(fixture.showSlugs)) expect(showLinks.some((href) => href.startsWith(`/shows/${slug}`)), slug).toBe(true);
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
    // The sort form: a GET to the page's section, with a select of every column.
    const form = main.querySelector('form[action$="#shows-section"]')!;
    expect(form.getAttribute("method")).toBe("get");
    expect(form.innerHTML).toContain('name="sort"');
    // A sort in the address is drawn by the server: newest first.
    const rows = (path: string) => plainPage(path).then((one) => [...one.querySelectorAll("#shows-section tbody tr")].map((row) => row.querySelector("a")?.getAttribute("href")));
    expect(await rows(`${placePath(fixture.slugs.city)}?sort=date&dir=desc`)).toEqual((await rows(placePath(fixture.slugs.city))).reverse());
  }, 60_000);

  it("a venue page holds its names, notes and what is written about it", async () => {
    const page = await plainPage(placePath(fixture.slugs.hall));
    for (const words of fixture.visible) expect(page.querySelector("main")?.textContent, words).toContain(words);
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
  }, 60_000);
});

describe("the place pages carry no standing text (HSA-663)", () => {
  it("a venue, a town and a country: no summary sentence and no lead, the summary in the metadata and JSON-LD", async () => {
    for (const slug of [fixture.slugs.hall, fixture.slugs.city, fixture.slugs.country, emptySlug]) {
      const page = await plainPage(placePath(slug));
      expectNoStandingText(page);
      expect(drawnText(page.querySelector("main")!), slug).not.toMatch(/\d+ shows? at /);
    }
  }, 60_000);
});

describe("the plain place pages load only the needed islands", () => {
  it("the list: the header's search box and the list itself", async () => {
    expect(islandScripts(await plainPage("/places"))).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "instant-table", PLAIN_ISLANDS["instant-table"]]);
  }, 60_000);

  it("a place page: the search box, the curator's Edit link and the shows table", async () => {
    const page = await plainPage(placePath(fixture.slugs.hall));
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "place-show-table", PLAIN_ISLANDS["place-show-table"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
    // The table's props are the show lines, never a private fact.
    const props = page.querySelector('script[data-island-props="place-show-table"]')?.textContent ?? "";
    expect((JSON.parse(props) as { rows: unknown[] }).rows.length).toBeGreaterThan(0);
    for (const secret of fixture.secret) expect(props, secret).not.toContain(secret);
  }, 60_000);

  it("a place with no shows: no shows table, so no table island", async () => {
    expect(islandScripts(await plainPage(placePath(emptySlug)))).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
  }, 60_000);
});

describe("the plain place pages leave these requests to Next.js", () => {
  it("draws the list for every key it reads, and the place page with a sort", async () => {
    for (const path of ["/places", "/places?q=x&sort=town&dir=asc", placePath(fixture.slugs.hall), `${placePath(fixture.slugs.city)}?sort=venue&dir=desc`]) {
      expect(await servers.answeredByPlain(path), path).toBe(true);
    }
  }, 60_000);

  it("forwards a key the page does not read", async () => {
    for (const path of ["/places?page=2", "/places?utm_source=x", `${placePath(fixture.slugs.hall)}?page=2`, `${placePath(fixture.slugs.hall)}?q=x`]) {
      expect(await servers.answeredByPlain(path), path).toBe(false);
    }
  }, 60_000);

  it("forwards an old, a deleted, a private and an unknown place, and Next.js answers 301, 410 and 404", async () => {
    const cases: [string, number][] = [
      [`/places/old-hall-${fixture.tag}`, 301],
      [`/places/gone-${fixture.tag}`, 410],
      [placePath(fixture.slugs.hidden), 404],
      [`/places/no-such-place-${fixture.tag}`, 404],
    ];
    await expectNextAnswers(servers, cases, placePath(fixture.slugs.hall));
  }, 60_000);

  it("forwards a request from Next.js's client router unchanged; a signed-in request it draws itself", async () => {
    await expectRouterRequestsForwarded(servers, ["/places", placePath(fixture.slugs.hall)]);
  }, 60_000);
});
