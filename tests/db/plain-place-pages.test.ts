// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_ISLANDS, startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { headFacts, pageDocument } from "../support/page-html";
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
import { place, seedPublicPlaces, show, type PublicPlaceFixture } from "../support/public-place-seed";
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
/** The places this test adds (HSA-665): a venue with six shows in the city, and a town with one venue and one show. */
let extra: { six: string; lone: string; oneTown: string; ballroom: string; loneHall: string };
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
  // The club gets a second name that no show uses; its first name stays the main name.
  const club = await db.place.findFirstOrThrow({ where: { slug: fixture.slugs.club }, include: { names: true } });
  const ballroom = `Club Ballroom ${fixture.tag}`;
  await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, 2, now())`, [await entity("PLACE_NAME"), club.id, ballroom]);
  await query(`UPDATE places SET "mainNameId" = $1 WHERE id = $2`, [club.names[0].id, club.id]);
  // A venue with six shows over two years, and a town with one venue and one show.
  const hallKind = await listValue("place_kinds", "name", "hall");
  const six = await place(hallKind, city.id, `six-hall-${fixture.tag}`, [`Six Hall ${fixture.tag}`]);
  for (const [i, month] of [1, 4, 7, 10, 2, 5].entries()) await show(`${1990 + Math.floor(i / 4)}-${month}-six-${fixture.tag}`, 1990 + Math.floor(i / 4), month, { placeId: six.id });
  const region = await db.place.findFirstOrThrow({ where: { slug: fixture.slugs.region } });
  const oneTown = await place(await listValue("place_kinds", "name", "city"), region.id, `one-town-${fixture.tag}`, [`One Town ${fixture.tag}`]);
  const lone = await place(hallKind, oneTown.id, `lone-hall-${fixture.tag}`, [`Lone Hall ${fixture.tag}`]);
  await show(`1995-03-01-lone-${fixture.tag}`, 1995, 3, { placeId: lone.id });
  extra = { six: `six-hall-${fixture.tag}`, lone: `lone-hall-${fixture.tag}`, oneTown: `one-town-${fixture.tag}`, ballroom, loneHall: `Lone Hall ${fixture.tag}` };
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

/**
 * The pages compared: the list and a search, a venue with five shows, one and six, a town and a
 * sort, a town with one show, a country, and a venue with no shows.
 */
const PATHS = () => [
  "/places",
  "/places?q=grand&sort=name&dir=asc",
  `/places?country=${fixture.slugs.country}&town=${fixture.slugs.city}&with=x`,
  placePath(fixture.slugs.hall),
  placePath(extra.lone),
  placePath(extra.six),
  placePath(fixture.slugs.city),
  `${placePath(fixture.slugs.city)}?sort=venue&dir=desc`,
  placePath(extra.oneTown),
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
    // One plain list (HSA-673): no "Browse by place" block; the country is a pill, a select with no script.
    expect([...main.querySelectorAll("h2")].map((h) => h.textContent)).not.toContain("Browse by place");
    // The page is read with no scripts, so the <noscript> form is parsed as elements.
    expect([...main.querySelectorAll("form noscript select")].map((select) => select.getAttribute("name"))).toEqual(["country", "state", "town", "with", "sort", "dir"]);
    expect([...main.querySelectorAll('form noscript select[name="country"] option')].map((option) => option.getAttribute("value"))).toContain(fixture.slugs.country);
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
  it("a venue, a town and a country: no summary sentence and no lead, the summary in the metadata", async () => {
    for (const slug of [fixture.slugs.hall, fixture.slugs.city, fixture.slugs.country, emptySlug]) {
      const page = await plainPage(placePath(slug));
      expectNoStandingText(page);
      expect(drawnText(page.querySelector("main")!), slug).not.toMatch(/\d+ shows? at /);
    }
  }, 60_000);
});

describe("the place pages by their size, with their names in the header (HSA-665)", () => {
  const main = async (slug: string) => (await plainPage(placePath(slug))).querySelector("main")!;
  const headings = (root: Element, level: string) => [...root.querySelectorAll(level)].map((h) => h.textContent?.trim());
  const nameLines = (root: Element) => [...root.querySelectorAll("[data-band-hero] [data-other-name]")].map((line) => line.textContent?.trim());

  it("no place has a Names section, a kind label or the chain in its visible breadcrumb; the JSON-LD keeps the chain", async () => {
    for (const slug of [fixture.slugs.hall, fixture.slugs.club, fixture.slugs.city, fixture.slugs.country, extra.lone]) {
      const page = await plainPage(placePath(slug));
      const root = page.querySelector("main")!;
      expect(headings(root, "h2").filter((h) => /^Names?\b/.test(h ?? "")), slug).toEqual([]);
      expect(drawnText(root), slug).not.toContain("(the main name)");
      expect([...root.querySelectorAll('nav[aria-label="Breadcrumb"] a')].map((a) => a.textContent), slug).toEqual(["Places"]);
    }
    const crumbs = headFacts(await plainPage(placePath(fixture.slugs.hall))).jsonLd.find((block) => block.includes("BreadcrumbList")) ?? "";
    for (const name of [fixture.names.country, fixture.names.region, fixture.names.city]) expect(crumbs).toContain(name);
  }, 60_000);

  it("another name is one line under the title: \"Called … in\" from its shows, or \"Also called\"; one name has no line", async () => {
    expect(nameLines(await main(fixture.slugs.hall))).toEqual([`Called ${fixture.names.hallOld} in 1977`]);
    expect(nameLines(await main(fixture.slugs.club))).toEqual([`Also called ${extra.ballroom}`]);
    expect(nameLines(await main(extra.six))).toEqual([]);
    // The main name's note goes with the place's notes.
    const notes = (await main(fixture.slugs.hall)).querySelector('[aria-labelledby="place-notes"]')?.textContent ?? "";
    expect(notes).toContain(`The hall was sold in 1978 ${fixture.tag}`);
    expect(notes).toContain(`Public place note ${fixture.tag}`);
  }, 60_000);

  it("a show under another name is marked in the list", async () => {
    const rows = [...(await main(fixture.slugs.hall)).querySelectorAll("#shows-section tbody tr")].map((row) => row.textContent ?? "");
    expect(rows).toHaveLength(5);
    expect(rows.filter((row) => row.includes(`as ${fixture.names.hallOld}`))).toHaveLength(2);
  }, 60_000);

  it("one show: the feature block, at a venue and at a town, where it names the venue; no key facts", async () => {
    for (const slug of [extra.lone, extra.oneTown]) {
      const root = await main(slug);
      expect(root.querySelector("#shows-section-heading")?.textContent, slug).toBe("One show");
      expect(root.querySelector("[data-feature-block]"), slug).not.toBeNull();
      expect(root.querySelector("[data-key-facts]"), slug).toBeNull();
    }
    expect((await main(extra.oneTown)).querySelector("[data-feature-block]")?.textContent).toContain(extra.loneHall);
  }, 60_000);

  it("six shows at a venue: the key facts, with the total once, and the shows by year", async () => {
    const root = await main(extra.six);
    // Each fact is its label, then its figure (the figure is drawn above it).
    expect(root.querySelector("[data-key-facts]")?.textContent).toBe("Shows6Years1990–1991");
    expect([...root.querySelectorAll("*")].filter((el) => el.children.length === 0 && el.textContent?.trim() === "6")).toHaveLength(1);
    expect(headings(root, "#shows-section h3")).toEqual(["1990", "1991"]);
  }, 60_000);

  it("nothing but the cite line comes after the shows", async () => {
    for (const slug of [fixture.slugs.hall, extra.six, extra.lone, fixture.slugs.city, extra.oneTown]) {
      const root = await main(slug);
      const shows = root.querySelector("#shows-section")!;
      // The cite line with its band, the wrapper that draws its rule.
      const cite = root.querySelector("[data-cite-band]")!;
      expect(cite.querySelector('[data-testid="cite-line"]'), slug).not.toBeNull();
      // Every element after the shows, outside them and the cite line, other than a script: none.
      const after = [...root.querySelectorAll("*")].filter((el) => shows.compareDocumentPosition(el) & 4 && !shows.contains(el) && !cite.contains(el) && el.tagName !== "SCRIPT" && el.tagName !== "LINK");
      expect(after.map((el) => el.outerHTML.slice(0, 120)), slug).toEqual([]);
    }
  }, 60_000);

  it("a town lists its venues busiest first, with the number in the heading, before its shows", async () => {
    const root = await main(fixture.slugs.city);
    expect(root.querySelector("#inside-place")?.textContent).toBe("3 venues");
    expect([...root.querySelectorAll('[aria-labelledby="inside-place"] li > a:first-child')].map((a) => a.textContent)).toEqual([`Six Hall ${fixture.tag}`, fixture.names.hallNew, fixture.names.club]);
  }, 60_000);
});

describe("the plain place pages load only the needed islands", () => {
  it("the list: the header's search box and the list itself", async () => {
    expect(islandScripts(await plainPage("/places"))).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "instant-table", PLAIN_ISLANDS["instant-table"]]);
  }, 60_000);

  it("a venue's page: the search box, the curator's Edit link and the cite line; its list of shows needs no script", async () => {
    for (const slug of [fixture.slugs.hall, extra.six, extra.lone]) {
      expect(islandScripts(await plainPage(placePath(slug))), slug).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
    }
  }, 60_000);

  it("a town's page: the search box, the curator's Edit link and the shows table", async () => {
    const page = await plainPage(placePath(fixture.slugs.city));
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
    for (const path of ["/places", "/places?q=x&sort=town&dir=asc&country=a&state=b&town=c&with=d", placePath(fixture.slugs.hall), `${placePath(fixture.slugs.city)}?sort=venue&dir=desc`]) {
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
