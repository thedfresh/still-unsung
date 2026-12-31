// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_ISLANDS, startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { query } from "../support/auth-fixtures";
import { entity, row } from "../support/show-builder";
import { headFacts, pageDocument } from "../support/page-html";
import { addOldAndGoneAddresses, expectNextAnswers, expectNoStandingText, expectRouterRequestsForwarded, expectSameHead, expectSameMain, islandScripts } from "../support/plain-record-pages";
import { seedPublicSongs, seedSongWithManyRows, type ManyRowsSong, type PublicSongFixture } from "../support/public-song-seed";
import { resetDatabase } from "../support/reset-database";

// The plain public server's song list and song page (HSA-609) against Next.js's, on invented
// songs: the same HTML inside <main>, the same head, every row and link with no script, only the
// needed islands, and the requests it leaves to Next.js. Next.js is the production build
// (`npm run build` first), as in plain-show-page.

const db = getPrisma();
let fixture: PublicSongFixture;
let many: ManyRowsSong;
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
  many = await seedSongWithManyRows(fixture.tag);
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

const closerSlug = () => `closer-song-${fixture.tag}`;
const manyPath = () => `/songs/${many.slug}`;
const songPath = () => `/songs/${fixture.slugs.main}`;

/** The pages compared: the plain list, a search and a writer, a name box, the song pages and a tab. */
const PATHS = () => ["/songs", `/songs?q=main&wrote=traditional&sort=wrote&dir=desc`, `/songs?sang=Singer&with=x`, songPath(), `${songPath()}?view=setlists`, `/songs/${fixture.slugs.suite}`, `/songs/${fixture.slugs.never}`, `/songs/${fixture.slugs.opener}`, `/songs/${closerSlug()}`, manyPath(), `${manyPath()}?view=setlists`, `${manyPath()}?who=${many.band}`, `${manyPath()}?view=setlists&place=${many.place}`];

describe("the plain server draws the song list and the song pages as Next.js does", () => {
  it("the same HTML inside <main>", async () => {
    await expectSameMain(servers, PATHS());
  }, 120_000);

  it("the same title, description, canonical, robots, og: lines and JSON-LD", async () => {
    await expectSameHead(servers, PATHS());
    const list = headFacts(pageDocument(await html(servers.plainOrigin, "/songs")));
    expect(list.lines).toContain(`canonical=${servers.next.origin}/songs`);
    expect(list.lines.find((line) => line.startsWith("robots=")) ?? "").not.toContain("noindex");
    const song = headFacts(pageDocument(await html(servers.plainOrigin, `${songPath()}?view=setlists`)));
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

  it("the song page holds every performance and link, with the song marked in each setlist by plain CSS", async () => {
    const page = await plainPage(songPath());
    const main = page.querySelector("main")!;
    const section = main.querySelector("#performances-section")!;
    const showLinks = [...section.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    // A row for each of shows 1, 3, 4 and 5; none for the private show 6 or the recording played at show 7.
    for (const n of [0, 2, 3, 4]) expect(showLinks.some((href) => href?.startsWith(`/shows/${fixture.showSlugs[n]}`)), fixture.showSlugs[n]).toBe(true);
    for (const n of [5, 6]) expect(showLinks.some((href) => href?.startsWith(`/shows/${fixture.showSlugs[n]}`)), fixture.showSlugs[n]).toBe(false);
    for (const words of fixture.visible) expect(main.textContent, words).toContain(words);
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
  }, 60_000);

  it("the mark's plain CSS finds the song in each setlist: in a set's line, and in the notes for a fragment and a quote", async () => {
    const section = (await plainPage(`${manyPath()}?view=setlists`)).querySelector("#performances-section")!;
    const css = [...section.querySelectorAll("style")].map((one) => one.textContent ?? "").find((text) => text.includes("--color-hit"))!;
    const marked = [...section.querySelectorAll(css.slice(0, css.indexOf("{")))];
    const rows = [...section.querySelectorAll("li[data-show-card]")];
    // Played at five shows; the fragment and the quote are in the notes only.
    const where = rows.map((row) => marked.filter((a) => row.contains(a)).map((a) => (a.closest(".card-notes") ? "notes" : "set")));
    expect(rows).toHaveLength(7);
    for (const i of [0, 1, 3, 5, 6]) expect(where[i], many.showSlugs[i]).toContain("set");
    for (const i of [2, 4]) expect(where[i], many.showSlugs[i]).toEqual(["notes"]);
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

  it("a song with two to five rows has its setlists, no tabs and no key facts; one never played has the plain empty line", async () => {
    const main = (await plainPage(songPath())).querySelector("main")!;
    expect(main.querySelector("#performances-section .date-entry")).toBeNull();
    expect(main.querySelector('nav[aria-label="Views of the page"]')).toBeNull();
    expect(main.querySelector("[data-key-facts]")).toBeNull();
    const never = (await plainPage(`/songs/${fixture.slugs.never}`)).querySelector("main")!;
    expect(never.querySelector("#performances-section")?.textContent).toContain("No performance is listed yet.");
  }, 60_000);
});

describe("a song with many rows (HSA-677)", () => {
  it("has the key facts of the counted performances, every row listed, and the line that says so, on both tabs", async () => {
    for (const path of [manyPath(), `${manyPath()}?view=setlists`]) {
      const main = (await plainPage(path)).querySelector("main")!;
      const facts = [...main.querySelectorAll("[data-key-facts] > div")].map((one) => [one.querySelector("dt")?.textContent, one.querySelector("dd")?.textContent]);
      expect(facts.slice(0, 3), path).toEqual([["Setlists", "5"], ["With a recording", "0"], ["Year", "1990"]]);
      expect(main.querySelector('[role="status"]')?.textContent, path).toBe("7 shows");
      expect(main.querySelector("#performances-section")?.textContent, path).toContain("5 performances, 2 more as a fragment or quote");
      expect([...main.querySelectorAll('nav[aria-label="Views of the page"] a')].map((a) => a.textContent), path).toEqual(["Performances", "Full setlists"]);
    }
  }, 60_000);

  it("each date of the list has its own gap, or its kind", async () => {
    const main = (await plainPage(manyPath())).querySelector("main")!;
    const lines = [...main.querySelectorAll("[data-dates] > p")].map((line) => line.querySelector("[data-gap], [data-kind]")?.textContent ?? null);
    // The gap counts the setlists between two counted plays: the shows of the fragment and the quote are two of them.
    expect(lines).toEqual([null, "Gap 0", "fragment", "Gap 1", "quote", "Gap 1", "Gap 0"]);
    const small = (await plainPage(`${manyPath()}?who=${many.band}`)).querySelector("main")!;
    expect(small.querySelectorAll("[data-dates] > p")).toHaveLength(4);
  }, 60_000);
});

describe("the plain song pages load only the needed islands", () => {
  it("a song with many rows: the filter row too, on both tabs", async () => {
    for (const path of [manyPath(), `${manyPath()}?view=setlists`]) expect(islandScripts(await plainPage(path)), path).toContain("filtered-lines");
  }, 60_000);

  it("the list: the header's search box and the list itself", async () => {
    const page = await plainPage("/songs");
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "instant-table", PLAIN_ISLANDS["instant-table"]]);
  }, 60_000);

  it("a song with a few rows: the search box and the curator's Edit link; its setlists are server HTML", async () => {
    const page = await plainPage(songPath());
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
  }, 60_000);

  it("a song never played: no performances, so no island for them", async () => {
    const page = await plainPage(`/songs/${fixture.slugs.never}`);
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "cite-copy", PLAIN_ISLANDS["cite-copy"]]);
  }, 60_000);
});

describe("the plain song pages leave these requests to Next.js", () => {
  it("draws the list for every key it reads, and the song page with a tab and a filter", async () => {
    for (const path of ["/songs", "/songs?q=x&sort=plays&dir=asc&wrote=words&sang=a&with=b", songPath(), `${songPath()}?view=setlists&rec=1`]) {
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
