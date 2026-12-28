// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_ISLANDS, PLAIN_LOADING_BAR, PLAIN_SHARED_CHUNK, startPlainServers, type PlainServers } from "../support/plain-servers";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getPrisma } from "@/lib/db";
import { RELEASE_KINDS } from "@/lib/data/sources/release";
import { SHOW_SECTION_TITLES } from "@/lib/data/wording/show-page";
import { headFacts, mainHtml, pageDocument } from "../support/page-html";
import { headScripts } from "../support/plain-record-pages";
import { seedPublicShow, type PublicShowFixture } from "../support/public-show-seed";
import { resetDatabase } from "../support/reset-database";

// The plain public server's show page (HSA-605) against Next.js's, on one invented show with every
// kind of content: the same HTML inside <main>, the same head, no script, and the requests it
// leaves to Next.js. Next.js is the production build (`npm run build` first), as in render-once.

const db = getPrisma();
let fixture: PublicShowFixture;
let servers: PlainServers;
const html = (origin: string, path: string) => servers.html(origin, path);

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedPublicShow();
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
});

const VIEWS = [
  { name: "Complete", query: "" },
  { name: "Verbose", query: "?view=verbose" },
];

describe("the plain server draws the show page as Next.js does", () => {
  it.each(VIEWS)("the $name view: the same HTML inside <main>", async ({ query }) => {
    const path = `/shows/${fixture.slug}${query}`;
    const [fromNext, fromPlain] = await Promise.all([html(servers.next.origin, path), html(servers.plainOrigin, path)]);
    // The plain page is its own, not Next.js's passed through.
    expect(fromPlain).not.toContain("/_next/");
    const nextMain = mainHtml(pageDocument(fromNext));
    expect(nextMain).toContain(fixture.workTitles.alpha);
    expect(mainHtml(pageDocument(fromPlain))).toBe(nextMain);
  }, 60_000);

  it.each(VIEWS)("the $name view: the same title, description, canonical, robots, og: lines and JSON-LD", async ({ query }) => {
    const path = `/shows/${fixture.slug}${query}`;
    const [fromNext, fromPlain] = await Promise.all([html(servers.next.origin, path), html(servers.plainOrigin, path)]);
    const nextHead = headFacts(pageDocument(fromNext));
    expect(nextHead.title).toContain("shows – StillUnsung");
    expect(nextHead.lines).toContain(`canonical=${servers.next.origin}/shows/${fixture.slug}`);
    expect(nextHead.jsonLd.length).toBeGreaterThanOrEqual(2);
    expect(headFacts(pageDocument(fromPlain))).toEqual(nextHead);
  }, 60_000);
});

describe("each view reads only its own source data (HSA-634)", () => {
  /** Every query the plain server runs for one page: this process runs it, on the one database driver. */
  async function queriesOf(view: string): Promise<{ text: string; values: unknown[] }[]> {
    const spy = vi.spyOn(Client.prototype, "query");
    try {
      await html(servers.plainOrigin, `/shows/${fixture.slug}${view}`);
      return spy.mock.calls.map((call) => {
        const [first, second] = call as unknown as [string | { text: string; values?: unknown[] }, unknown[] | undefined];
        return typeof first === "string" ? { text: first, values: second ?? [] } : { text: first.text, values: first.values ?? second ?? [] };
      });
    } finally {
      spy.mockRestore();
    }
  }
  /** The reads of a table about the show record itself ("Written about", "Mentioned in"). The works a song quotes are read by segment. */
  const readsOf = (queries: { text: string; values: unknown[] }[], table: string) =>
    queries.filter(({ text, values }) => new RegExp(`^\\s*SELECT [^]*? FROM "public"\\."${table}" AS "t0"`).test(text) && values.flat().includes(fixture.showId));

  it("the Complete view reads the citations of the show record alone, but for its songs' releases, and no Written about or Mentioned in", async () => {
    const parts = await db.$queryRaw<{ id: number }[]>`
      SELECT id FROM sets WHERE "showId" = ${fixture.showId}
      UNION SELECT g.id FROM segments g JOIN sets s ON s.id = g."setId" WHERE s."showId" = ${fixture.showId}
      UNION SELECT id FROM recordings WHERE "showId" = ${fixture.showId}
      UNION SELECT id FROM bill_entries WHERE "showId" = ${fixture.showId}
      UNION SELECT id FROM lineup_entries WHERE "showId" = ${fixture.showId}`;
    expect(parts.length).toBeGreaterThan(4);
    const complete = await queriesOf("");
    const allCitations = complete.filter(({ text }) => text.includes('"citations"'));
    // The one read of the parts' citations: the releases the songs are on (HSA-643), only sources of a release kind.
    const isReleaseRead = ({ text, values }: { text: string; values: unknown[] }) => text.includes('"source_kinds"') && RELEASE_KINDS.every((kind) => values.flat().includes(kind));
    expect(allCitations.filter(isReleaseRead)).toHaveLength(1);
    // That read is of the song rows only, and it takes no words of a citation.
    const releaseRead = allCitations.filter(isReleaseRead)[0];
    const segments = await db.$queryRaw<{ id: number }[]>`SELECT g.id FROM segments g JOIN sets s ON s.id = g."setId" WHERE s."showId" = ${fixture.showId}`;
    const otherParts = parts.filter(({ id }) => !segments.some((segment) => segment.id === id));
    expect(otherParts.length).toBeGreaterThan(0);
    expect(otherParts.filter(({ id }) => releaseRead.values.flat().includes(id))).toEqual([]);
    expect(releaseRead.text).not.toMatch(/"(note|excerpt)"/);
    const citations = allCitations.filter((query) => !isReleaseRead(query));
    expect(citations.map(({ text }) => text)).toHaveLength(1);
    const values = citations[0].values.flat();
    expect(values).toContain(fixture.showId);
    expect(parts.filter(({ id }) => values.includes(id))).toEqual([]);
    expect(readsOf(complete, "references")).toEqual([]);
    expect(readsOf(complete, "backlinks")).toEqual([]);

    // The Verbose view does read them: the test sees such a read when there is one.
    const verbose = await queriesOf("?view=verbose");
    const wide = verbose.filter(({ text }) => text.includes('"citations"')).flatMap(({ values: list }) => list.flat());
    expect(parts.some(({ id }) => wide.includes(id))).toBe(true);
    expect(readsOf(verbose, "references").length).toBeGreaterThan(0);
    expect(readsOf(verbose, "backlinks").length).toBeGreaterThan(0);
  }, 60_000);
});

describe("the plain show page needs no JavaScript", () => {
  it("sends no script but JSON-LD and the islands' (props and bundle), and the page holds every section of the Complete view", async () => {
    const page = pageDocument(await html(servers.plainOrigin, `/shows/${fixture.slug}`));
    const kindsOnPage = ["cite-copy", "curator-view-hint", "curator-view-tab", "edit-link", "search-box"];
    // The head lists every file of the page's island bundles, each once (HSA-619), and the loading bar's script.
    const head = headScripts(page);
    expect(head.preloads).toHaveLength(new Set(head.preloads).size);
    expect([...head.preloads].sort()).toEqual([...kindsOnPage.map((kind) => PLAIN_ISLANDS[kind]), PLAIN_SHARED_CHUNK].sort());
    expect(head.scripts).toEqual([PLAIN_LOADING_BAR]);
    expect(page.querySelectorAll('link[as="script"]')).toHaveLength(0);
    const scripts = [...page.querySelectorAll('body script:not([type="application/ld+json"])')];
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) {
      const isProps = script.getAttribute("type") === "application/json" && script.hasAttribute("data-island-props");
      const isBundle = script.getAttribute("type") === "module" && Object.values(PLAIN_ISLANDS).includes(script.getAttribute("src") ?? "");
      expect(isProps || isBundle, script.outerHTML).toBe(true);
    }
    // The header search box and the curator's parts: four kinds of island (the Sources link is in the Verbose view).
    const kinds = new Set([...page.querySelectorAll("[data-island]")].map((one) => one.getAttribute("data-island")));
    expect([...kinds].sort()).toEqual(kindsOnPage);
    // With no script the search box is a form to /search.
    expect(page.querySelector('header form[action="/search"][method="get"]')).not.toBeNull();
    const text = page.querySelector("main")?.textContent ?? "";
    const { singer, songGuest, showGuest, doubtGuest, member, instrument } = fixture.people;
    for (const words of [...Object.values(fixture.workTitles), fixture.talkWords, singer, songGuest, showGuest, doubtGuest, member, instrument]) expect(text, words).toContain(words);
    const titles = SHOW_SECTION_TITLES;
    for (const heading of [titles.firstsAndLasts, titles.stageTalk, titles.onStage, titles.recordings, titles.about, titles.moreShows]) expect(text, heading).toContain(heading);
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
  }, 60_000);

  it("the Verbose view holds its rows, and every link of either view is a plain address that answers", async () => {
    const verbose = pageDocument(await html(servers.plainOrigin, `/shows/${fixture.slug}?view=verbose`));
    const text = verbose.querySelector("main")?.textContent ?? "";
    for (const words of fixture.detailsVisible) expect(text, words).toContain(words);
    const complete = pageDocument(await html(servers.plainOrigin, `/shows/${fixture.slug}`));
    const hrefs = new Set([verbose, complete].flatMap((page) => [...page.querySelectorAll("main a[href]")].map((a) => a.getAttribute("href") ?? "")));
    expect(hrefs.size).toBeGreaterThan(5);
    for (const href of hrefs) {
      if (/^https?:\/\//.test(href)) continue;
      if (href.startsWith("#")) {
        // A note's link goes to its place on the same page.
        expect([verbose, complete].some((page) => page.getElementById(href.slice(1))), href).toBe(true);
        continue;
      }
      expect(href, href).toMatch(/^\/[^/]/);
      const response = await fetch(`${servers.plainOrigin}${href}`, { redirect: "manual" });
      expect(response.status, href).toBe(200);
      await response.arrayBuffer();
    }
  }, 120_000);
});

describe("the plain server leaves these requests to Next.js", () => {
  const answeredByPlain = (path: string, headers?: Record<string, string>) => servers.answeredByPlain(path, headers);

  it("draws the Complete and the Verbose view itself, with any other query", async () => {
    expect(await answeredByPlain(`/shows/${fixture.slug}`)).toBe(true);
    expect(await answeredByPlain(`/shows/${fixture.slug}?view=verbose`)).toBe(true);
    expect(await answeredByPlain(`/shows/${fixture.slug}?utm_source=test`)).toBe(true);
  }, 60_000);

  it("forwards an unknown slug, the Sources view, an old or unknown view name and two views", async () => {
    for (const path of [
      "/shows/no-such-show",
      // Not a show, and not a year of the archive: a 404. (A real year is a period page, HSA-603.)
      "/shows/0042",
      `/shows/${fixture.slug}?view=sources`,
      `/shows/${fixture.slug}?view=details`,
      `/shows/${fixture.slug}?view=complete`,
      `/shows/${fixture.slug}?view=compact`,
      `/shows/${fixture.slug}?view=`,
      `/shows/${fixture.slug}?view=verbose&view=verbose`,
    ]) {
      expect(await answeredByPlain(path), path).toBe(false);
    }
  }, 60_000);

  it("draws a signed-in request itself: the curator's parts are islands", async () => {
    const cookie = "authjs.session-token=invented-token";
    expect(await answeredByPlain(`/shows/${fixture.slug}`, { Cookie: cookie })).toBe(true);
  });

  it("forwards a request from Next.js's client router unchanged (HSA-607)", async () => {
    const path = `/shows/${fixture.slug}`;
    expect(await answeredByPlain(`${path}?_rsc=abc12`)).toBe(false);
    for (const [name, value] of [["rsc", "1"], ["next-router-state-tree", "%5B%5D"], ["next-router-prefetch", "1"], ["next-router-segment-prefetch", "/_tree"]]) {
      expect(await answeredByPlain(path, { [name]: value }), name).toBe(false);
      expect(servers.lastForwarded()?.headers[name]).toBe(value);
    }
  }, 60_000);

  it("forwards a path that starts with //", async () => {
    expect(await answeredByPlain(`//shows/${fixture.slug}`)).toBe(false);
    expect(await answeredByPlain(`//x/shows/${fixture.slug}`)).toBe(false);
  });
});
