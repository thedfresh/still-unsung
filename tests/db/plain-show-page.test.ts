import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getPrisma } from "@/lib/db";
import { SHOW_SECTION_TITLES } from "@/lib/data/wording/show-page";
import { assetTable } from "@/public-server/assets";
import { PAGES } from "@/public-server/pages";
import { createPublicServer } from "@/public-server/server";
import { startPageServer, type PageServer } from "../support/page-server";
import { headFacts, mainHtml, pageDocument } from "../support/page-html";
import { seedPublicShow, type PublicShowFixture } from "../support/public-show-seed";
import { resetDatabase } from "../support/reset-database";

// The plain public server's show page (HSA-605) against Next.js's, on one invented show with every
// kind of content: the same HTML inside <main>, the same head, no script, and the requests it
// leaves to Next.js. Next.js is the production build (`npm run build` first), as in render-once.

// The bundle resolves these to the stand-ins (scripts/public-server/build.ts); so does this test.
vi.mock("next/link", () => import("@/public-server/stubs/next-link"));
vi.mock("next/image", () => import("@/public-server/stubs/next-image"));
vi.mock("next/navigation", () => import("@/public-server/stubs/next-navigation"));
vi.mock("next/headers", () => import("@/public-server/stubs/next-headers"));
vi.mock("next/server", () => import("@/public-server/stubs/next-server"));

const db = getPrisma();
let fixture: PublicShowFixture;
let next: PageServer;
/** The plain server in front of the real Next.js. */
let plain: http.Server;
/** The plain server in front of a stand-in Next.js, which records what reaches it. */
let plainToStandIn: http.Server;
let standIn: http.Server;
const forwarded: { url: string; cookie: string | undefined }[] = [];
const savedAuthUrl = process.env.AUTH_URL;

const listen = async (server: http.Server) => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
const close = (server: http.Server | undefined) => new Promise((resolve) => (server ? server.close(resolve) : resolve(null)));

let plainOrigin = "";
let standInPlainOrigin = "";

function plainServer(nextUrl: string): http.Server {
  return createPublicServer({
    next: new URL(nextUrl),
    assets: assetTable({ stylesheet: "/_public/styles.test.css", files: [] }, "/nowhere", "/nowhere", []),
    pages: PAGES,
    navItems: async () => [{ href: "/shows", label: "Shows" }],
    health: async () => ({ report: {}, httpStatus: 200 }),
    log: () => {},
  });
}

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedPublicShow();
  next = await startPageServer();
  // Both servers build absolute addresses from the one configured origin (`siteOrigin`).
  process.env.AUTH_URL = next.origin;
  plain = plainServer(next.origin);
  plainOrigin = await listen(plain);
  standIn = http.createServer((req, res) => {
    forwarded.push({ url: req.url ?? "", cookie: req.headers.cookie });
    res.writeHead(299, { "Content-Type": "text/plain" });
    res.end("from Next.js");
  });
  plainToStandIn = plainServer(await listen(standIn));
  standInPlainOrigin = await listen(plainToStandIn);
}, 120_000);

afterAll(async () => {
  process.env.AUTH_URL = savedAuthUrl;
  await close(plain);
  await close(plainToStandIn);
  await close(standIn);
  await next?.stop();
});

/** The HTML of a path from one server; it must answer 200. */
async function html(origin: string, path: string): Promise<string> {
  const response = await fetch(`${origin}${path}`, { redirect: "manual" });
  expect(response.status, `${origin}${path}`).toBe(200);
  return response.text();
}

const VIEWS = [
  { name: "Complete", query: "" },
  { name: "Verbose", query: "?view=verbose" },
];

describe("the plain server draws the show page as Next.js does", () => {
  it.each(VIEWS)("the $name view: the same HTML inside <main>", async ({ query }) => {
    const path = `/shows/${fixture.slug}${query}`;
    const [fromNext, fromPlain] = await Promise.all([html(next.origin, path), html(plainOrigin, path)]);
    // The plain page is its own, not Next.js's passed through.
    expect(fromPlain).not.toContain("/_next/");
    const nextMain = mainHtml(pageDocument(fromNext));
    expect(nextMain).toContain(fixture.workTitles.alpha);
    expect(mainHtml(pageDocument(fromPlain))).toBe(nextMain);
  }, 60_000);

  it.each(VIEWS)("the $name view: the same title, description, canonical, robots, og: lines and JSON-LD", async ({ query }) => {
    const path = `/shows/${fixture.slug}${query}`;
    const [fromNext, fromPlain] = await Promise.all([html(next.origin, path), html(plainOrigin, path)]);
    const nextHead = headFacts(pageDocument(fromNext));
    expect(nextHead.title).toContain("shows – StillUnsung");
    expect(nextHead.lines).toContain(`canonical=${next.origin}/shows/${fixture.slug}`);
    expect(nextHead.jsonLd.length).toBeGreaterThanOrEqual(2);
    expect(headFacts(pageDocument(fromPlain))).toEqual(nextHead);
  }, 60_000);
});

describe("the plain show page needs no JavaScript", () => {
  it("sends no script but JSON-LD, and the page holds every section of the Complete view", async () => {
    const page = pageDocument(await html(plainOrigin, `/shows/${fixture.slug}`));
    expect(page.querySelectorAll('script:not([type="application/ld+json"]), link[rel="modulepreload"], link[as="script"]')).toHaveLength(0);
    const text = page.querySelector("main")?.textContent ?? "";
    const { singer, songGuest, showGuest, doubtGuest, member, instrument } = fixture.people;
    for (const words of [...Object.values(fixture.workTitles), fixture.talkWords, singer, songGuest, showGuest, doubtGuest, member, instrument]) expect(text, words).toContain(words);
    const titles = SHOW_SECTION_TITLES;
    for (const heading of [titles.firstsAndLasts, titles.stageTalk, titles.onStage, titles.recordings, titles.about, titles.moreShows]) expect(text, heading).toContain(heading);
    for (const secret of fixture.secret) expect(page.documentElement.outerHTML, secret).not.toContain(secret);
  }, 60_000);

  it("the Verbose view holds its rows, and every link of either view is a plain address that answers", async () => {
    const verbose = pageDocument(await html(plainOrigin, `/shows/${fixture.slug}?view=verbose`));
    const text = verbose.querySelector("main")?.textContent ?? "";
    for (const words of fixture.detailsVisible) expect(text, words).toContain(words);
    const complete = pageDocument(await html(plainOrigin, `/shows/${fixture.slug}`));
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
      const response = await fetch(`${plainOrigin}${href}`, { redirect: "manual" });
      expect(response.status, href).toBe(200);
      await response.arrayBuffer();
    }
  }, 120_000);
});

describe("the plain server leaves these requests to Next.js", () => {
  /** True when the plain server answered the path itself; false when it reached the stand-in. */
  async function answeredByPlain(path: string, headers: Record<string, string> = {}): Promise<boolean> {
    const before = forwarded.length;
    const response = await fetch(`${standInPlainOrigin}${path}`, { redirect: "manual", headers });
    await response.text();
    if (response.status === 299) {
      expect(forwarded.at(-1)?.url).toBe(path);
      return false;
    }
    expect(response.status, path).toBe(200);
    expect(forwarded.length).toBe(before);
    return true;
  }

  it("draws the Complete and the Verbose view itself, with any other query", async () => {
    expect(await answeredByPlain(`/shows/${fixture.slug}`)).toBe(true);
    expect(await answeredByPlain(`/shows/${fixture.slug}?view=verbose`)).toBe(true);
    expect(await answeredByPlain(`/shows/${fixture.slug}?utm_source=test`)).toBe(true);
  }, 60_000);

  it("forwards an unknown slug, the Sources view, an old or unknown view name and two views", async () => {
    for (const path of [
      "/shows/no-such-show",
      "/shows/1980",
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

  it("forwards a signed-in request, with its cookie", async () => {
    const cookie = "authjs.session-token=invented-token";
    expect(await answeredByPlain(`/shows/${fixture.slug}`, { Cookie: cookie })).toBe(false);
    expect(forwarded.at(-1)?.cookie).toBe(cookie);
  });

  it("forwards a path that starts with //", async () => {
    expect(await answeredByPlain(`//shows/${fixture.slug}`)).toBe(false);
    expect(await answeredByPlain(`//x/shows/${fixture.slug}`)).toBe(false);
  });
});
