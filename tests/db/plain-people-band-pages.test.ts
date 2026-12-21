// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_ISLANDS, startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { headFacts, pageDocument } from "../support/page-html";
import { addOldAndGoneAddresses, expectListAndRecordHead, expectNextAnswers, expectRouterRequestsForwarded, expectSameHead, expectSameMain, islandScripts } from "../support/plain-record-pages";
import { seedPublicBands, type PublicBandFixture } from "../support/public-band-seed";
import { resetDatabase } from "../support/reset-database";

// The plain public server's people list, person page, band list and band page (HSA-611) against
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
  fixture = await seedPublicBands({ venues: true, twoBands: true });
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

/** The pages compared: the people list and a filter, two people and a sort, the band list, and both bands. */
const PATHS = () => [
  "/people",
  `/people?q=${fixture.tag}&who=all&sort=shows`,
  personPath(fixture.slugs.jane),
  `${personPath(fixture.slugs.jane)}?sort=venue&dir=desc`,
  personPath(fixture.slugs.gus),
  "/bands",
  bandPath(fixture.slugs.bandA),
  bandPath(fixture.slugs.bandB),
];

describe("the plain server draws the people and band lists and pages as Next.js does", () => {
  it("the same HTML inside <main>", async () => {
    await expectSameMain(servers, PATHS());
  }, 120_000);

  it("the same title, description, canonical, robots, og: lines and JSON-LD", async () => {
    await expectSameHead(servers, PATHS());
    await expectListAndRecordHead(servers, { list: "/people", search: "/people?q=jane", recordPath: personPath(fixture.slugs.jane) });
    const band = headFacts(await plainPage(bandPath(fixture.slugs.bandA)));
    expect(band.lines).toContain(`canonical=${servers.next.origin}${bandPath(fixture.slugs.bandA)}`);
    expect(band.jsonLd.length).toBeGreaterThan(0);
  }, 120_000);
});

describe("the plain people and band pages need no JavaScript", () => {
  it("the people list holds every musician as a row with their bands, and its form is a plain GET form", async () => {
    const page = await plainPage("/people");
    const main = page.querySelector("main")!;
    const links = hrefsIn(main);
    for (const slug of [fixture.slugs.jane, fixture.slugs.gus]) expect(links, slug).toContain(personPath(slug));
    // Jane's row names both her bands.
    for (const slug of [fixture.slugs.bandA, fixture.slugs.bandB]) expect(links, slug).toContain(bandPath(slug));
    // Tim plays nothing, so he is not a musician; a private person has no row.
    expect(links).not.toContain(personPath(fixture.slugs.tim));
    expect(links).not.toContain(personPath(fixture.slugs.hiddenPerson));
    const form = main.querySelector('form[action="/people"]')!;
    expect(form.getAttribute("method")).toBe("get");
    expect(form.querySelector("noscript")?.innerHTML).toContain('type="submit"');
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
  }, 60_000);

  it("the people list reads its filter from the address", async () => {
    const main = (await plainPage(`/people?q=${encodeURIComponent(fixture.names.gus)}&who=all`)).querySelector("main")!;
    const people = hrefsIn(main).filter((href) => href.startsWith("/people/"));
    expect(people).toContain(personPath(fixture.slugs.gus));
    expect(people).not.toContain(personPath(fixture.slugs.jane));
    expect((main.querySelector('input[name="q"]') as HTMLInputElement | null)?.value).toBe(fixture.names.gus);
    expect((main.querySelector('select[name="who"]') as HTMLSelectElement | null)?.value).toBe("all");
  }, 60_000);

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
});

describe("the plain people and band pages load only the needed islands", () => {
  it("the people list: the header's search box and the list's form", async () => {
    const page = await plainPage("/people");
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "person-list-form", PLAIN_ISLANDS["person-list-form"]]);
    expect(JSON.parse(page.querySelector('script[data-island-props="person-list-form"]')?.textContent ?? "")).toEqual({ query: { q: "", sort: "name", who: "musicians", page: 1 } });
  }, 60_000);

  it("a person page: the search box, the curator's Edit link and the shows table", async () => {
    const page = await plainPage(personPath(fixture.slugs.jane));
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "person-show-table", PLAIN_ISLANDS["person-show-table"]]);
    // The table's props are the appearances, never a private fact.
    const props = page.querySelector('script[data-island-props="person-show-table"]')?.textContent ?? "";
    expect((JSON.parse(props) as { rows: unknown[] }).rows.length).toBeGreaterThan(0);
    for (const secret of fixture.secret) expect(props, secret).not.toContain(secret);
  }, 60_000);

  it("a person with no shows: no shows table, so no table island", async () => {
    expect(islandScripts(await plainPage(personPath(fixture.slugs.tim)))).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"]]);
  }, 60_000);

  it("the band list: only the search box; a band page: the search box and the Edit link", async () => {
    expect(islandScripts(await plainPage("/bands"))).toEqual(["search-box", PLAIN_ISLANDS["search-box"]]);
    expect(islandScripts(await plainPage(bandPath(fixture.slugs.bandA)))).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"]]);
  }, 60_000);
});

describe("the plain people and band pages leave these requests to Next.js", () => {
  it("draws the lists for every key they read, and the person page with a sort", async () => {
    for (const path of ["/people", "/people?q=x&who=all&sort=shows&page=1", personPath(fixture.slugs.jane), `${personPath(fixture.slugs.jane)}?sort=role&dir=desc`, "/bands", bandPath(fixture.slugs.bandA)]) {
      expect(await servers.answeredByPlain(path), path).toBe(true);
    }
  }, 60_000);

  it("forwards a key the page does not read", async () => {
    for (const path of ["/people?utm_source=x", `${personPath(fixture.slugs.jane)}?q=x`, "/bands?sort=name", `${bandPath(fixture.slugs.bandA)}?sort=date`]) {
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
    await expectRouterRequestsForwarded(servers, ["/people", personPath(fixture.slugs.jane), "/bands", bandPath(fixture.slugs.bandA)]);
  }, 60_000);
});
