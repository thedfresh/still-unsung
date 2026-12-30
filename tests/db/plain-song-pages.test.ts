// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_ISLANDS, startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { query } from "../support/auth-fixtures";
import { entity, row } from "../support/show-builder";
import { headFacts, pageDocument } from "../support/page-html";
import { addOldAndGoneAddresses, expectNextAnswers, expectNoStandingText, expectRouterRequestsForwarded, expectSameHead, expectSameMain, islandScripts } from "../support/plain-record-pages";
import { seedPublicSongs, type PublicSongFixture } from "../support/public-song-seed";
import { resetDatabase } from "../support/reset-database";

// The plain public server's song list and song page (HSA-609) against Next.js's, on invented
// songs: the same HTML inside <main>, the same head, every row and link with no script, only the
// needed islands, and the requests it leaves to Next.js. Next.js is the production build
// (`npm run build` first), as in plain-show-page.

const db = getPrisma();
let fixture: PublicSongFixture;
let servers: PlainServers;
const html = (origin: string, path: string) => servers.html(origin, path);
const plainPage = async (path: string) => pageDocument(await html(servers.plainOrigin, path));

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedPublicSongs();
  // An old address of the main song, and one of a deleted song.
  const main = await db.work.findFirstOrThrow({ where: { slug: fixture.slugs.main } });
  await addOldAndGoneAddresses(db, { list: "/songs", kind: "WORK", entityId: main.id, old: `old-main-${fixture.tag}`, gone: `gone-${fixture.tag}` });
  // A doubtful year written and "written for" (HSA-664: the header keeps every uncertain mark), and a book that carries the song ("Also in").
  const writer = await db.person.findFirstOrThrow({ where: { name: `Writer ${fixture.tag}` } });
  await query(`UPDATE works SET "dateYear" = 1970, "dateCertainty" = 'POSSIBLE', "writtenForPersonId" = $1, "writtenForCertainty" = 'POSSIBLE' WHERE id = $2`, [writer.id, main.id]);
  const book = await db.source.findFirstOrThrow({ where: { title: `Test Book ${fixture.tag}` } });
  await row("source_works", ["id", "sourceId", "workId"], [await entity("SOURCE_WORK"), book.id, main.id]);
  // A song with one performance has a page: the feature block (the size rule `one`).
  await query(`UPDATE works SET slug = $1 WHERE title = $2`, [closerSlug(), fixture.titles.closer]);
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

const closerSlug = () => `closer-song-${fixture.tag}`;
const songPath = () => `/songs/${fixture.slugs.main}`;

/** The pages compared: the plain list, a search and a writer, a name box, the song pages and a sort. */
const PATHS = () => ["/songs", `/songs?q=main&wrote=traditional&sort=wrote&dir=desc`, `/songs?sang=Singer&with=x`, songPath(), `${songPath()}?sort=venue&dir=desc`, `/songs/${fixture.slugs.suite}`, `/songs/${fixture.slugs.never}`, `/songs/${fixture.slugs.opener}`, `/songs/${closerSlug()}`];

describe("the plain server draws the song list and the song pages as Next.js does", () => {
  it("the same HTML inside <main>", async () => {
    await expectSameMain(servers, PATHS());
  }, 120_000);

  it("the same title, description, canonical, robots, og: lines and JSON-LD", async () => {
    await expectSameHead(servers, PATHS());
    const list = headFacts(pageDocument(await html(servers.plainOrigin, "/songs")));
    expect(list.lines).toContain(`canonical=${servers.next.origin}/songs`);
    expect(list.lines.find((line) => line.startsWith("robots=")) ?? "").not.toContain("noindex");
    const song = headFacts(pageDocument(await html(servers.plainOrigin, `${songPath()}?sort=venue`)));
    expect(song.lines).toContain(`canonical=${servers.next.origin}${songPath()}`);
    expect(song.jsonLd).toHaveLength(2);
  }, 120_000);
});

describe("the plain song pages need no JavaScript", () => {
  it("the list holds every song as a row and a link, and its filter is a plain GET form", async () => {
    const page = await plainPage("/songs?q=opener");
    const main = page.querySelector("main")!;
    const hrefs = [...main.querySelectorAll("tbody a[href]")].map((a) => a.getAttribute("href"));
    // The list holds the songs heard at a public show; the others (a suite, a song never played) have no row.
    for (const slug of [fixture.slugs.main, fixture.slugs.opener]) expect(hrefs).toContain(`/songs/${slug}`);
    expect(hrefs).not.toContain(`/songs/${fixture.slugs.never}`);
    // The address's search is drawn by the server: the other rows are in the HTML, hidden.
    const shown = [...main.querySelectorAll("tbody tr:not([hidden])")].map((row) => row.textContent ?? "");
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.every((row) => row.includes(fixture.titles.opener))).toBe(true);
    const form = main.querySelector('form[action="/songs"]');
    expect(form?.getAttribute("method")).toBe("get");
    expect((main.querySelector('input[name="q"]') as HTMLInputElement | null)?.value).toBe("opener");
    const text = page.documentElement.outerHTML;
    for (const secret of fixture.secret) expect(text, secret).not.toContain(secret);
  }, 60_000);

  it("the song page holds every performance and link, and the table sorts by its no-script form", async () => {
    const page = await plainPage(songPath());
    const main = page.querySelector("main")!;
    const table = main.querySelector("#performances-section table")!;
    const showLinks = [...table.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    // A row for each of shows 1, 3, 4 and 5; none for the private show 6 or the recording played at show 7.
    for (const n of [0, 2, 3, 4]) expect(showLinks.some((href) => href?.startsWith(`/shows/${fixture.showSlugs[n]}`)), fixture.showSlugs[n]).toBe(true);
    for (const n of [5, 6]) expect(showLinks.some((href) => href?.startsWith(`/shows/${fixture.showSlugs[n]}`)), fixture.showSlugs[n]).toBe(false);
    for (const words of fixture.visible) expect(main.textContent, words).toContain(words);
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
    // The sort form: a GET to the page's section, with a select of every column.
    const form = main.querySelector('form[action$="#performances-section"]')!;
    expect(form.getAttribute("method")).toBe("get");
    expect(form.innerHTML).toContain('name="sort"');
    // A sort in the address is drawn by the server: newest first.
    const rows = (path: string) => plainPage(path).then((one) => [...one.querySelectorAll("#performances-section tbody tr")].map((row) => row.querySelector("a")?.getAttribute("href")));
    expect(await rows(`${songPath()}?sort=date&dir=desc`)).toEqual((await rows(songPath())).reverse());
  }, 60_000);
});

describe("the song pages carry no standing text (HSA-663)", () => {
  it("no summary sentence and no provisional note; the summary is in the metadata and the Markdown copy", async () => {
    for (const path of [songPath(), `/songs/${fixture.slugs.never}`]) expectNoStandingText(await plainPage(path));
    const copy = await servers.html(servers.plainOrigin, `${songPath()}.md`);
    expect(copy).toContain(`The archive documents “${fixture.titles.main}” in `);
  }, 60_000);
});

describe("the song page's order and sections (HSA-664)", () => {
  it("nothing but the cite line comes after the performances", async () => {
    expect((await plainPage(`/songs/${closerSlug()}`)).querySelector("#performances-section [data-feature-block]")).not.toBeNull();
    for (const path of [songPath(), `/songs/${fixture.slugs.never}`, `/songs/${fixture.slugs.opener}`, `/songs/${closerSlug()}`]) {
      const main = (await plainPage(path)).querySelector("main")!;
      const article = main.querySelector("article")!;
      const body = article.querySelector("[data-record-body]")!;
      // The body is one column of sections, and the performances are its last.
      expect(body.children, path).toHaveLength(1);
      expect(body.firstElementChild?.lastElementChild?.id, path).toBe("performances-section");
      expect(article.lastElementChild, path).toBe(body);
      const after: Element[] = [];
      for (let next = article.nextElementSibling; next; next = next.nextElementSibling) if (next.tagName !== "SCRIPT") after.push(next);
      expect(after.map((one) => one.hasAttribute("data-cite-band")), path).toEqual([true]);
    }
  }, 60_000);

  it("has no versions section on any song page; the read keeps the versions for the lyrics work", async () => {
    for (const path of [songPath(), `/songs/${fixture.slugs.suite}`, `/songs/${fixture.slugs.never}`]) {
      const main = (await plainPage(path)).querySelector("main")!;
      expect(main.querySelector("#versions"), path).toBeNull();
      expect(main.textContent, path).not.toContain("Versions and variants");
      expect(main.textContent, path).not.toContain(`Studio Version ${fixture.tag}`);
    }
    const read = await getPublicWorkPage(fixture.slugs.main);
    expect(read?.versions.map((version) => version.name)).toEqual([`Studio Version ${fixture.tag}`]);
    expect(read?.versions[0].variants.map((variant) => variant.name)).toEqual([`Late Variant ${fixture.tag}`]);
  }, 60_000);

  it("still shows the suite parts, written about, outside links, other sources, 'credited as' and the uncertain marks", async () => {
    const main = (await plainPage(songPath())).querySelector("main")!;
    const headings = [...main.querySelectorAll("h2, h3")].map((one) => one.textContent);
    for (const words of ["Part of a suite", "Albums and other sources", "Also in", "Written about", "Elsewhere"]) expect(headings, words).toContain(words);
    expect(main.textContent).toContain(`Test Book ${fixture.tag}`);
    const header = main.querySelector("[data-band-hero]")!;
    expect(header.textContent).toContain("Credited as");
    expect(header.textContent).toContain(`Written for Writer ${fixture.tag}`);
    // The doubtful year written and the doubtful "written for" each keep their mark. A probable credit reads as a firm one (HSA-411).
    expect(header.querySelectorAll("[data-uncertain]").length).toBeGreaterThanOrEqual(2);
    expect(header.textContent).toContain(`Player ${fixture.tag}`);
    // No "About the song" section: those facts are in the header.
    expect(main.querySelector("#about-song")).toBeNull();
    const suite = (await plainPage(`/songs/${fixture.slugs.suite}`)).querySelector("main")!;
    expect([...suite.querySelectorAll("h2")].map((one) => one.textContent)).toContain("Parts of the suite");
  }, 60_000);

  it("a song with two to five rows has the table and no key facts; one never played has the plain empty line", async () => {
    const main = (await plainPage(songPath())).querySelector("main")!;
    expect(main.querySelectorAll("#performances-section tbody tr")).toHaveLength(4);
    expect(main.querySelector("[data-key-facts]")).toBeNull();
    expect(main.querySelector("[data-year-chart]")).toBeNull();
    const never = (await plainPage(`/songs/${fixture.slugs.never}`)).querySelector("main")!;
    expect(never.querySelector("#performances-section")?.textContent).toContain("No performance is listed yet.");
  }, 60_000);
});

describe("the plain song pages load only the needed islands", () => {
  it("the list: the header's search box and the list itself", async () => {
    const page = await plainPage("/songs");
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "instant-table", PLAIN_ISLANDS["instant-table"]]);
  }, 60_000);

  it("the song page: the search box, the curator's Edit link and the performances table", async () => {
    const page = await plainPage(songPath());
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "performance-table", PLAIN_ISLANDS["performance-table"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
    // The table's props are the performances' facts, never the private ones.
    const props = page.querySelector('script[data-island-props="performance-table"]')?.textContent ?? "";
    expect((JSON.parse(props) as { rows: unknown[] }).rows.length).toBeGreaterThan(0);
    for (const secret of fixture.secret) expect(props, secret).not.toContain(secret);
  }, 60_000);

  it("a song never played: no performances table, so no table island", async () => {
    const page = await plainPage(`/songs/${fixture.slugs.never}`);
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
  }, 60_000);
});

describe("the plain song pages leave these requests to Next.js", () => {
  it("draws the list for every key it reads, and the song page with a sort", async () => {
    for (const path of ["/songs", "/songs?q=x&sort=plays&dir=asc&wrote=words&sang=a&with=b", songPath(), `${songPath()}?sort=gap&dir=desc`]) {
      expect(await servers.answeredByPlain(path), path).toBe(true);
    }
  }, 60_000);

  it("forwards a key the page does not read", async () => {
    for (const path of ["/songs?page=2", "/songs?utm_source=x", `${songPath()}?page=2`, `${songPath()}?q=x`]) {
      expect(await servers.answeredByPlain(path), path).toBe(false);
    }
  }, 60_000);

  it("forwards an old, a deleted, a private and an unknown song, and Next.js answers 301, 410 and 404", async () => {
    const cases: [string, number][] = [
      [`/songs/old-main-${fixture.tag}`, 301],
      [`/songs/gone-${fixture.tag}`, 410],
      [`/songs/private-${fixture.tag}`, 404],
      [`/songs/no-such-song-${fixture.tag}`, 404],
    ];
    await expectNextAnswers(servers, cases, songPath());
  }, 60_000);

  it("forwards a request from Next.js's client router unchanged; a signed-in request it draws itself", async () => {
    await expectRouterRequestsForwarded(servers, ["/songs", songPath()]);
  }, 60_000);
});
