import { expect } from "vitest";
import type { getPrisma } from "@/lib/db";
import { headFacts, mainHtml, pageDocument } from "./page-html";
import { PLAIN_ISLANDS, PLAIN_LOADING_BAR, PLAIN_SHARED_CHUNK, type PlainServers } from "./plain-servers";

// The checks that every record page of the plain public server shares (HSA-609, HSA-610): the
// same HTML and head as Next.js, the islands a page loads, and the requests left to Next.js.
// A test imports `plain-servers` first, for its mocks; this module only takes its servers.

/**
 * Add an old address of a record (a rename or a merge leaves one) and the address of a deleted
 * record of the same kind. Returns both paths: Next.js answers them 301 and 410.
 */
export async function addOldAndGoneAddresses(
  db: ReturnType<typeof getPrisma>,
  at: { list: string; kind: "WORK" | "PLACE" | "PERSON" | "BAND"; entityId: number; old: string; gone: string },
): Promise<{ old: string; gone: string }> {
  const old = `${at.list}/${at.old}`;
  const gone = `${at.list}/${at.gone}`;
  await db.address.create({ data: { path: old, entityId: at.entityId } });
  const deleted = await db.entity.create({ data: { kind: at.kind } });
  await db.address.create({ data: { path: gone, entityId: deleted.id } });
  await db.entity.delete({ where: { id: deleted.id } });
  return { old, gone };
}

/** Each path has the same HTML inside `<main>` on both servers, and the plain page is its own. */
export async function expectSameMain(servers: PlainServers, paths: readonly string[]): Promise<void> {
  for (const path of paths) {
    const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, path), servers.html(servers.plainOrigin, path)]);
    // The plain page is its own, not Next.js's passed through.
    expect(fromPlain, path).not.toContain("/_next/");
    const nextMain = mainHtml(pageDocument(fromNext));
    expect(nextMain.length, path).toBeGreaterThan(500);
    expect(mainHtml(pageDocument(fromPlain)), path).toBe(nextMain);
  }
}

/** Each path has the same title, description, canonical, robots, og: lines and JSON-LD on both servers. */
export async function expectSameHead(servers: PlainServers, paths: readonly string[]): Promise<void> {
  for (const path of paths) {
    const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, path), servers.html(servers.plainOrigin, path)]);
    const nextHead = headFacts(pageDocument(fromNext));
    expect(nextHead.title, path).toContain("StillUnsung");
    expect(headFacts(pageDocument(fromPlain)), path).toEqual(nextHead);
  }
}

/**
 * The plain server's head of a list and one of its records: the list is indexed, with a canonical
 * link to itself; a search of the list is not indexed; the record page, at `recordPath` with a sort
 * in the address, has a canonical link to its plain address and JSON-LD.
 */
export async function expectListAndRecordHead(servers: PlainServers, at: { list: string; search: string; recordPath: string }): Promise<void> {
  const head = async (path: string) => headFacts(pageDocument(await servers.html(servers.plainOrigin, path)));
  const robots = (lines: string[]) => lines.find((line) => line.startsWith("robots=")) ?? "";
  const list = await head(at.list);
  expect(list.lines).toContain(`canonical=${servers.next.origin}${at.list}`);
  expect(robots(list.lines)).not.toContain("noindex");
  expect(robots((await head(at.search)).lines)).toContain("noindex");
  const record = await head(`${at.recordPath}?sort=band`);
  expect(record.lines).toContain(`canonical=${servers.next.origin}${at.recordPath}`);
  expect(record.jsonLd.length).toBeGreaterThan(0);
}

/**
 * The scripts in a page's body that are not JSON-LD: an island's props and bundle, in order. The
 * head's scripts (the loading bar, the module preloads, HSA-619) are `headScripts`.
 */
export function islandScripts(page: Document): string[] {
  return [...page.querySelectorAll('body script:not([type="application/ld+json"]), body link[rel="modulepreload"], body link[as="script"]')].map((one) => one.getAttribute("src") ?? one.getAttribute("data-island-props") ?? one.tagName);
}

/**
 * The script files of a page's head (HSA-619): each module preload's address, then each script's.
 * A page with islands preloads every file of their bundles, once each; every page loads the loading bar.
 */
export function headScripts(page: Document): { preloads: string[]; scripts: string[] } {
  return {
    preloads: [...page.querySelectorAll('head link[rel="modulepreload"]')].map((link) => link.getAttribute("href") ?? ""),
    scripts: [...page.querySelectorAll('head script:not([type="application/ld+json"])')].map((script) => script.getAttribute("src") ?? "inline"),
  };
}

/**
 * The show list's one island (HSA-608, HSA-631), at `/shows` and at each date address: after the
 * header's search box (HSA-607), the pill row's HTML, its props as JSON and one module script; the
 * head preloads every file of both bundles, the shared one once (HSA-619), and loads the loading
 * bar. The cards stay outside the island. Gives the island's element.
 */
export function expectShowListIsland(page: Document): Element {
  const scripts = [...page.querySelectorAll('body script:not([type="application/ld+json"]), body link[rel="modulepreload"], body link[as="script"]')];
  // The header's search box, the list's tinted header (HSA-670) and the pill row.
  expect(scripts.map((one) => one.getAttribute("type") ?? one.tagName)).toEqual(["application/json", "module", "application/json", "module", "application/json", "module"]);
  expect(scripts[1].getAttribute("src")).toBe(PLAIN_ISLANDS["search-box"]);
  expect(scripts[3].getAttribute("src")).toBe(PLAIN_ISLANDS["list-hero"]);
  expect(scripts[5].getAttribute("src")).toBe(PLAIN_ISLANDS["filtered-cards"]);
  expect(headScripts(page)).toEqual({ preloads: [PLAIN_ISLANDS["search-box"], PLAIN_SHARED_CHUNK, PLAIN_ISLANDS["list-hero"], PLAIN_ISLANDS["filtered-cards"]], scripts: [PLAIN_LOADING_BAR] });
  const island = page.querySelector('main [data-island="filtered-cards"]')!;
  expect(island.querySelector("[data-show-card]")).toBeNull();
  return island;
}

/**
 * Each path goes to Next.js, which answers with its status; a 301 goes to `redirectTo`. The
 * plain server leaves an old, a deleted, a private and an unknown record to Next.js.
 */
export async function expectNextAnswers(servers: PlainServers, cases: readonly [string, number][], redirectTo: string): Promise<void> {
  for (const [path, status] of cases) {
    expect(await servers.answeredByPlain(path), path).toBe(false);
    const response = await fetch(`${servers.plainOrigin}${path}`, { redirect: "manual" });
    await response.text();
    expect(response.status, path).toBe(status);
    if (status === 301) expect(new URL(response.headers.get("location") ?? "", servers.plainOrigin).pathname).toBe(redirectTo);
  }
}

/** The standing text a record page no longer shows (HSA-663). */
const STANDING_TEXT = [/The archive records /, /The counts are provisional/i, /are not listed/, /Studio sessions and interviews are included/];

/**
 * A record page (song, place, band, person) with no standing text (HSA-663): the tinted header
 * with the key facts in it, no summary sentence, no "The archive records …", no "provisional"
 * note and no list of what is left out. The summary is still the metadata's description. The
 * JSON-LD does not hold it: markup says only what the page shows. Returns the summary.
 */
export function expectNoStandingText(page: Document): string {
  const main = page.querySelector("main")!;
  const text = drawnText(main);
  const summary = page.querySelector('head meta[name="description"]')?.getAttribute("content") ?? "";
  expect(summary.length, "the metadata keeps the summary").toBeGreaterThan(0);
  expect(text, "the summary sentence").not.toContain(summary);
  for (const words of STANDING_TEXT) expect(text, String(words)).not.toMatch(words);
  const descriptions = headFacts(page).jsonLd.map((block) => (JSON.parse(block) as { description?: string }).description);
  expect(descriptions, "the JSON-LD does not hold the summary").not.toContain(summary);
  const hero = main.querySelector("[data-band-hero]");
  expect(hero?.querySelector("h1"), "the title in the tinted header").not.toBeNull();
  const facts = main.querySelector("[data-key-facts]");
  if (facts) expect(hero?.contains(facts), "the key facts in the tinted header").toBe(true);
  return summary;
}

/** The text a reader sees in `root`: its text with no `<script>` (the JSON-LD, an island's props). */
export function drawnText(root: Element): string {
  const copy = root.cloneNode(true) as Element;
  for (const script of copy.querySelectorAll("script")) script.remove();
  return copy.textContent ?? "";
}

/** The number of times a figure such as "3 shows" stands in the text, not as part of "13 shows". */
export function timesShown(text: string, figure: string): number {
  return text.match(new RegExp(`(?<![\\d,])${figure.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\d])`, "g"))?.length ?? 0;
}

/**
 * A request from Next.js's client router (an `_rsc` query, an `RSC` or `Next-Router-*` header)
 * reaches Next.js unchanged. A signed-in request the plain server draws itself: the curator's
 * Edit link is an island (HSA-607), so a session cookie changes nothing.
 */
export async function expectRouterRequestsForwarded(servers: PlainServers, paths: readonly string[]): Promise<void> {
  for (const path of paths) {
    expect(await servers.answeredByPlain(`${path}?_rsc=abc12`), path).toBe(false);
    for (const [name, value] of [["rsc", "1"], ["next-router-state-tree", "%5B%5D"], ["next-router-prefetch", "1"]]) {
      expect(await servers.answeredByPlain(path, { [name]: value }), `${path} ${name}`).toBe(false);
      expect(servers.lastForwarded()?.headers[name]).toBe(value);
    }
    expect(await servers.answeredByPlain(path, { Cookie: "authjs.session-token=invented-token" }), path).toBe(true);
  }
}
