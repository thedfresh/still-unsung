// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_ISLANDS, startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { headFacts, mainHtml, pageDocument } from "../support/page-html";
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
  // An old address of the main song (a rename or a merge leaves one), and one of a deleted song.
  const main = await db.work.findFirstOrThrow({ where: { slug: fixture.slugs.main } });
  await db.address.create({ data: { path: `/songs/old-main-${fixture.tag}`, entityId: main.id } });
  const gone = await db.entity.create({ data: { kind: "WORK" } });
  await db.address.create({ data: { path: `/songs/gone-${fixture.tag}`, entityId: gone.id } });
  await db.entity.delete({ where: { id: gone.id } });
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

const songPath = () => `/songs/${fixture.slugs.main}`;

/** The pages compared: the plain list, a search and a tab, a name box, the song pages and a sort. */
const PATHS = () => ["/songs", `/songs?q=main&wrote=words&sort=plays&dir=desc`, `/songs?sang=Singer`, songPath(), `${songPath()}?sort=venue&dir=desc`, `/songs/${fixture.slugs.suite}`, `/songs/${fixture.slugs.never}`];

describe("the plain server draws the song list and the song pages as Next.js does", () => {
  it("the same HTML inside <main>", async () => {
    for (const path of PATHS()) {
      const [fromNext, fromPlain] = await Promise.all([html(servers.next.origin, path), html(servers.plainOrigin, path)]);
      // The plain page is its own, not Next.js's passed through.
      expect(fromPlain, path).not.toContain("/_next/");
      const nextMain = mainHtml(pageDocument(fromNext));
      expect(nextMain.length, path).toBeGreaterThan(500);
      expect(mainHtml(pageDocument(fromPlain)), path).toBe(nextMain);
    }
  }, 120_000);

  it("the same title, description, canonical, robots, og: lines and JSON-LD", async () => {
    for (const path of PATHS()) {
      const [fromNext, fromPlain] = await Promise.all([html(servers.next.origin, path), html(servers.plainOrigin, path)]);
      const nextHead = headFacts(pageDocument(fromNext));
      expect(nextHead.title, path).toContain("StillUnsung");
      expect(headFacts(pageDocument(fromPlain)), path).toEqual(nextHead);
    }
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

/** The scripts of a page that are not JSON-LD: an island's props and bundle, in order. */
function islandScripts(page: Document): string[] {
  return [...page.querySelectorAll('script:not([type="application/ld+json"]), link[rel="modulepreload"], link[as="script"]')].map((one) => one.getAttribute("src") ?? one.getAttribute("data-island-props") ?? one.tagName);
}

describe("the plain song pages load only the needed islands", () => {
  it("the list: the header's search box and the list itself", async () => {
    const page = await plainPage("/songs");
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "instant-table", PLAIN_ISLANDS["instant-table"]]);
  }, 60_000);

  it("the song page: the search box, the curator's Edit link and the performances table", async () => {
    const page = await plainPage(songPath());
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"], "performance-table", PLAIN_ISLANDS["performance-table"]]);
    // The table's props are the performances' facts, never the private ones.
    const props = page.querySelector('script[data-island-props="performance-table"]')?.textContent ?? "";
    expect((JSON.parse(props) as { rows: unknown[] }).rows.length).toBeGreaterThan(0);
    for (const secret of fixture.secret) expect(props, secret).not.toContain(secret);
  }, 60_000);

  it("a song never played: no performances table, so no table island", async () => {
    const page = await plainPage(`/songs/${fixture.slugs.never}`);
    expect(islandScripts(page)).toEqual(["search-box", PLAIN_ISLANDS["search-box"], "edit-link", PLAIN_ISLANDS["edit-link"]]);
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
    for (const [path, status] of cases) {
      expect(await servers.answeredByPlain(path), path).toBe(false);
      const response = await fetch(`${servers.plainOrigin}${path}`, { redirect: "manual" });
      await response.text();
      expect(response.status, path).toBe(status);
      if (status === 301) expect(new URL(response.headers.get("location") ?? "", servers.plainOrigin).pathname).toBe(songPath());
    }
  }, 60_000);

  it("forwards a request from Next.js's client router unchanged; a signed-in request it draws itself", async () => {
    for (const path of ["/songs", songPath()]) {
      expect(await servers.answeredByPlain(`${path}?_rsc=abc12`), path).toBe(false);
      for (const [name, value] of [["rsc", "1"], ["next-router-state-tree", "%5B%5D"], ["next-router-prefetch", "1"]]) {
        expect(await servers.answeredByPlain(path, { [name]: value }), `${path} ${name}`).toBe(false);
        expect(servers.lastForwarded()?.headers[name]).toBe(value);
      }
      // The curator's Edit link is an island (HSA-607): a session cookie changes nothing here.
      expect(await servers.answeredByPlain(path, { Cookie: "authjs.session-token=invented-token" }), path).toBe(true);
    }
  }, 60_000);
});
