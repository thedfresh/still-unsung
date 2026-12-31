// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_ISLANDS, startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listPublicBands } from "@/lib/data/public/band";
import { readListedShowFacts } from "@/lib/data/public/list-facts";
import { getPrisma } from "@/lib/db";
import { headFacts, pageDocument } from "../support/page-html";
import {
  addOldAndGoneAddresses,
  drawnText,
  expectNextAnswers,
  expectNoStandingText,
  expectRouterRequestsForwarded,
  expectSameHead,
  expectSameMain,
  islandScripts,
  timesShown,
} from "../support/plain-record-pages";
import { seedPublicBands, type PublicBandFixture } from "../support/public-band-seed";
import { resetDatabase } from "../support/reset-database";

// The plain public server's person page, band list and band page (HSA-611) against
// Next.js's, on invented bands and people: band A with members, band B, and Jane, a member of
// both. The same HTML inside <main>, the same head, every row and link with no script, only the
// needed islands, and the requests it leaves to Next.js. Next.js is the production build
// (`npm run build` first).

const db = getPrisma();
let fixture: PublicBandFixture;
let servers: PlainServers;
const plainPage = async (path: string) => pageDocument(await servers.html(servers.plainOrigin, path));
const personPath = (slug: string) => `/people/${slug}`;
const bandPath = (slug: string) => `/bands/${slug}`;
const taperSlug = () => `only-taper-${fixture.tag}`;
const hrefsIn = (root: ParentNode, selector = "a[href]") => [...root.querySelectorAll(selector)].map((a) => a.getAttribute("href") ?? "");

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedPublicBands({ venues: true, twoBands: true, many: true });
  // An old address of Jane and of band A, and one of a deleted person and a deleted band.
  const jane = await db.person.findFirstOrThrow({ where: { slug: fixture.slugs.jane } });
  await addOldAndGoneAddresses(db, { list: "/people", kind: "PERSON", entityId: jane.id, old: `old-jane-${fixture.tag}`, gone: `gone-${fixture.tag}` });
  const bandA = await db.band.findFirstOrThrow({ where: { slug: fixture.slugs.bandA } });
  await addOldAndGoneAddresses(db, { list: "/bands", kind: "BAND", entityId: bandA.id, old: `old-band-${fixture.tag}`, gone: `gone-${fixture.tag}` });
  // Tim plays nothing: page text gives him a page with no shows (HSA-633). A person who only taped has none.
  const tim = await db.person.findFirstOrThrow({ where: { slug: fixture.slugs.tim } });
  await db.entity.update({ where: { id: tim.id }, data: { pageText: `Tim's page ${fixture.tag}.` } });
  const show = await db.show.findFirstOrThrow({ where: { slug: { not: null } }, select: { id: true } });
  const taper = await db.entity.create({ data: { kind: "PERSON" } });
  await db.person.create({ data: { id: taper.id, name: `Only Taper ${fixture.tag}`, key: taperSlug(), slug: taperSlug() } });
  const recording = await db.entity.create({ data: { kind: "RECORDING" } });
  await db.recording.create({ data: { id: recording.id, showId: show.id, taperId: taper.id } });
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

/** The setlists tab of a band page (HSA-675). */
const setlistsPath = (slug: string) => `${bandPath(slug)}?view=setlists`;

/** The pages compared: two people and a sort, the band list, three bands, and both tabs of the band with many shows. */
const PATHS = () => [
  personPath(fixture.slugs.jane),
  `${personPath(fixture.slugs.jane)}?sort=venue&dir=desc`,
  personPath(fixture.slugs.gus),
  "/bands",
  bandPath(fixture.slugs.bandA),
  bandPath(fixture.slugs.bandB),
  bandPath(fixture.many.slug),
  setlistsPath(fixture.many.slug),
  `${bandPath(fixture.many.slug)}?song=no-such-song&view=setlists`,
];

describe("the plain server draws the people and band lists and pages as Next.js does", () => {
  it("the same HTML inside <main>", async () => {
    await expectSameMain(servers, PATHS());
  }, 120_000);

  it("the same title, description, canonical, robots, og: lines and JSON-LD", async () => {
    await expectSameHead(servers, PATHS());
    expect(headFacts(await plainPage(personPath(fixture.slugs.jane))).lines).toContain(`canonical=${servers.next.origin}${personPath(fixture.slugs.jane)}`);
    const band = headFacts(await plainPage(bandPath(fixture.slugs.bandA)));
    expect(band.lines).toContain(`canonical=${servers.next.origin}${bandPath(fixture.slugs.bandA)}`);
    expect(band.jsonLd.length).toBeGreaterThan(0);
    // The setlists tab points search engines to the band's page (HSA-675).
    expect(headFacts(await plainPage(setlistsPath(fixture.many.slug))).lines).toContain(`canonical=${servers.next.origin}${bandPath(fixture.many.slug)}`);
  }, 120_000);
});

describe("the plain people and band pages need no JavaScript", () => {
  it("a person page holds every show and band as links, and the table sorts by its no-script form", async () => {
    const page = await plainPage(personPath(fixture.slugs.jane));
    const main = page.querySelector("main")!;
    const showLinks = hrefsIn(main, "#shows-section table a[href]");
    for (const slug of [fixture.showSlugs.first, fixture.showSlugs.guest]) expect(showLinks.some((href) => href.startsWith(`/shows/${slug}`)), slug).toBe(true);
    for (const slug of [fixture.slugs.bandA, fixture.slugs.bandB]) expect(hrefsIn(main), slug).toContain(bandPath(slug));
    for (const words of [fixture.names.jane, `guitar ${fixture.tag}`, `Public person note ${fixture.tag}`, fixture.names.song]) expect(main.textContent, words).toContain(words);
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
    const form = main.querySelector('form[action$="#shows-section"]')!;
    expect(form.getAttribute("method")).toBe("get");
    expect(form.innerHTML).toContain('name="sort"');
    // A sort in the address is drawn by the server: newest first.
    const rows = (path: string) => plainPage(path).then((one) => [...one.querySelectorAll("#shows-section tbody tr")].map((row) => row.querySelector("a")?.getAttribute("href")));
    const oldestFirst = await rows(personPath(fixture.slugs.jane));
    expect(oldestFirst.length).toBeGreaterThan(1);
    expect(await rows(`${personPath(fixture.slugs.jane)}?sort=date&dir=desc`)).toEqual([...oldestFirst].reverse());
  }, 60_000);

  it("the band list holds every public band as a link", async () => {
    const page = await plainPage("/bands");
    const links = hrefsIn(page.querySelector("main")!);
    for (const slug of [fixture.slugs.bandA, fixture.slugs.bandB]) expect(links, slug).toContain(bandPath(slug));
    expect(links).not.toContain(bandPath(fixture.slugs.hiddenBand));
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
  }, 60_000);

  it("the band list's header has the three facts, and each listed show counts once (HSA-681)", async () => {
    const header = (await plainPage("/bands")).querySelector("main [data-list-header]")!;
    expect(header.querySelector("h1")?.textContent).toBe("Bands");
    const tiles = [...header.querySelectorAll("[data-key-facts] > div")].map((item) => [item.querySelector("dt")?.textContent ?? "", Number(item.querySelector("dd")?.textContent?.replace(/,/g, ""))] as const);
    expect(tiles.map(([label]) => label.replace(/s$/, ""))).toEqual(["Solo show", "With a band", "Guest appearance"]);
    const { facts } = await readListedShowFacts(db);
    expect(tiles.reduce((sum, [, count]) => sum + count, 0)).toBe(facts.shows);
    expect(tiles[2][1]).toBeGreaterThan(0);
    // The fact and the section with the same name count the same shows.
    expect(tiles[2][1]).toBe((await listPublicBands(db)).sitIn.reduce((sum, band) => sum + band.shows, 0));
  }, 60_000);

  it("a band page holds its members, every show card and its notes as links and text", async () => {
    const page = await plainPage(bandPath(fixture.slugs.bandA));
    const main = page.querySelector("main")!;
    const links = hrefsIn(main);
    expect(links).toContain(personPath(fixture.slugs.jane));
    expect(links).not.toContain(personPath(fixture.slugs.hiddenPerson));
    for (const slug of [fixture.showSlugs.first, fixture.showSlugs.guest, fixture.showSlugs.absent, fixture.showSlugs.late, fixture.showSlugs.sitIn]) {
      expect(links.some((href) => href.startsWith(`/shows/${slug}`)), slug).toBe(true);
    }
    for (const words of fixture.visible) expect(main.textContent, words).toContain(words);
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
    // Band B lists Jane as a member too.
    expect(hrefsIn((await plainPage(bandPath(fixture.slugs.bandB))).querySelector("main")!)).toContain(personPath(fixture.slugs.jane));
  }, 60_000);

  it("a band with a few shows has no tabs and no key facts, and shows its setlists (HSA-675)", async () => {
    const main = (await plainPage(bandPath(fixture.slugs.bandA))).querySelector("main")!;
    expect(main.querySelector('nav[aria-label="Views of the page"]')).toBeNull();
    expect(main.querySelector("[data-key-facts]")).toBeNull();
    expect(main.querySelectorAll("li.show-line").length).toBeGreaterThan(0);
    expect(main.querySelector("li.date-entry")).toBeNull();
    expect(main.querySelector('[role="search"]')).toBeNull();
    expect(main.textContent).toContain(fixture.names.song);
  }, 60_000);

  it("a band with many shows: both tabs show every show and link with no script, and no song counts (HSA-675)", async () => {
    const shows = (main: Element) => fixture.many.showSlugs.filter((slug) => hrefsIn(main).some((href) => href.startsWith(`/shows/${slug}`)));
    const dates = (await plainPage(bandPath(fixture.many.slug))).querySelector("main")!;
    const tabs = [...dates.querySelectorAll('nav[aria-label="Views of the page"] a')];
    expect(tabs.map((tab) => [tab.textContent, tab.getAttribute("href"), tab.getAttribute("aria-current")])).toEqual([
      ["Shows", bandPath(fixture.many.slug), "page"],
      ["Full setlists", setlistsPath(fixture.many.slug), null],
    ]);
    expect(dates.querySelector("[data-key-facts]")).not.toBeNull();
    expect(shows(dates)).toEqual(fixture.many.showSlugs);
    // Shows in a row at one venue share an entry; the dates tab has no filter bar and no setlists.
    expect([...dates.querySelectorAll("li.date-entry")].map((entry) => entry.querySelectorAll("[data-dates] > p").length)).toEqual([3, 1, 1, 2]);
    expect(dates.querySelector('[role="search"]')).toBeNull();
    expect(dates.textContent).not.toContain(fixture.many.song);
    // Each date is heard with its venue.
    expect(dates.querySelector(`a[href^="/shows/${fixture.many.showSlugs[1]}"]`)?.textContent).toBe(`1980-05-02 Midnight, Long Hall ${fixture.tag}`);

    const setlists = (await plainPage(setlistsPath(fixture.many.slug))).querySelector("main")!;
    expect(setlists.querySelector('nav[aria-label="Views of the page"] a[aria-current="page"]')?.textContent).toBe("Full setlists");
    expect(shows(setlists)).toEqual(fixture.many.showSlugs);
    expect(setlists.querySelector('[role="search"]')).not.toBeNull();
    expect(setlists.textContent).toContain(fixture.many.song);
    for (const main of [dates, setlists]) expect(drawnText(main)).not.toMatch(/\d+\s+songs?\b/i);
  }, 60_000);
});

describe("the person and band pages carry no standing text (HSA-663)", () => {
  /** The counts of the key facts row: no "3 shows" repeats one in words, and no note under a count repeats its number. */
  const expectEachTotalOnce = (page: Document) => {
    const main = page.querySelector("main")!;
    const counts = [...main.querySelectorAll("[data-key-facts] > div")]
      .map((tile) => ({ label: tile.querySelector("dt")?.textContent ?? "", figure: tile.querySelector("dd")?.textContent ?? "" }))
      .filter((tile) => /^\d+$/.test(tile.figure));
    expect(counts.length).toBeGreaterThan(0);
    for (const { label, figure } of counts) {
      expect(label, "the note under the count").not.toMatch(new RegExp(`\\b${figure}\\b`));
      const noun = /band/i.test(label) ? "band" : "show";
      for (const words of [`${figure} ${noun}`, `${figure} ${noun}s`]) expect(timesShown(drawnText(main), words), words).toBe(0);
    }
  };

  it("a person page: no summary sentence, the summary in the metadata, each total once", async () => {
    const page = await plainPage(personPath(fixture.slugs.jane));
    expectNoStandingText(page);
    expectEachTotalOnce(page);
  }, 60_000);

  it("a band page: no summary sentence, the summary in the metadata, each total once, and the band's colour as the rule", async () => {
    for (const slug of [fixture.slugs.bandA, fixture.slugs.bandB, fixture.many.slug]) {
      const page = await plainPage(bandPath(slug));
      expectNoStandingText(page);
      // Only a band with many shows has key facts (HSA-675).
      if (slug === fixture.many.slug) expectEachTotalOnce(page);
      const hero = page.querySelector("main [data-band-hero]")!;
      // The bar is the band's own: the hero sits on the band's theme class.
      expect(hero.className).toContain("border-band-bar");
      expect(hero.className.split(" ")[0]).toMatch(/^band-/);
    }
  }, 60_000);

  it("the band list has no \"provisional\" line", async () => {
    expect((await plainPage("/bands")).querySelector("main")?.textContent).not.toMatch(/provisional/i);
  }, 60_000);
});

describe("the plain people and band pages load only the needed islands", () => {
  it("a person page: the search box, the curator's Edit link and the shows table", async () => {
    const page = await plainPage(personPath(fixture.slugs.jane));
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "person-show-table", PLAIN_ISLANDS["person-show-table"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
    // The table's props are the appearances, never a private fact.
    const props = page.querySelector('script[data-island-props="person-show-table"]')?.textContent ?? "";
    expect((JSON.parse(props) as { rows: unknown[] }).rows.length).toBeGreaterThan(0);
    for (const secret of fixture.secret) expect(props, secret).not.toContain(secret);
  }, 60_000);

  it("a person with no shows: no shows table, so no table island", async () => {
    expect(islandScripts(await plainPage(personPath(fixture.slugs.tim)))).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
  }, 60_000);

  it("the band list: only the search box; a band page: the search box and the Edit link", async () => {
    expect(islandScripts(await plainPage("/bands"))).toEqual(["search-box", PLAIN_ISLANDS["search-box"]]);
    expect(islandScripts(await plainPage(bandPath(fixture.slugs.bandA)))).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
    // The setlists tab adds its pill row (HSA-675).
    expect(islandScripts(await plainPage(setlistsPath(fixture.many.slug)))).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "filtered-lines", PLAIN_ISLANDS["filtered-lines"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
  }, 60_000);
});

describe("the plain people and band pages leave these requests to Next.js", () => {
  it("draws the lists for every key they read, and the person page with a sort", async () => {
    for (const path of [personPath(fixture.slugs.jane), `${personPath(fixture.slugs.jane)}?sort=role&dir=desc`, "/bands", bandPath(fixture.slugs.bandA), setlistsPath(fixture.many.slug)]) {
      expect(await servers.answeredByPlain(path), path).toBe(true);
    }
  }, 60_000);

  it("forwards a key the page does not read", async () => {
    for (const path of [`${personPath(fixture.slugs.jane)}?q=x`, "/bands?sort=name", `${bandPath(fixture.slugs.bandA)}?sort=date`]) {
      expect(await servers.answeredByPlain(path), path).toBe(false);
    }
  }, 60_000);

  it("forwards an old, a deleted, a private, a taper's and an unknown person, and Next.js answers 301, 410 and 404", async () => {
    const cases: [string, number][] = [
      [`/people/old-jane-${fixture.tag}`, 301],
      [`/people/gone-${fixture.tag}`, 410],
      [personPath(fixture.slugs.hiddenPerson), 404],
      // A person who only taped has no page (HSA-633).
      [personPath(taperSlug()), 404],
      [`/people/no-such-person-${fixture.tag}`, 404],
    ];
    await expectNextAnswers(servers, cases, personPath(fixture.slugs.jane));
    // The people list is gone: its address forwards to the bands.
    await expectNextAnswers(servers, [["/people", 301]], "/bands");
  }, 60_000);

  it("forwards an old, a deleted, a private and an unknown band, and Next.js answers 301, 410 and 404", async () => {
    const cases: [string, number][] = [
      [`/bands/old-band-${fixture.tag}`, 301],
      [`/bands/gone-${fixture.tag}`, 410],
      [bandPath(fixture.slugs.hiddenBand), 404],
      [`/bands/no-such-band-${fixture.tag}`, 404],
    ];
    await expectNextAnswers(servers, cases, bandPath(fixture.slugs.bandA));
  }, 60_000);

  it("forwards a request from Next.js's client router unchanged; a signed-in request it draws itself", async () => {
    await expectRouterRequestsForwarded(servers, [personPath(fixture.slugs.jane), "/bands", bandPath(fixture.slugs.bandA)]);
  }, 60_000);
});
