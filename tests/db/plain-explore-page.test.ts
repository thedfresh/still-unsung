// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { headFacts, mainHtml, pageDocument, withoutReactIds } from "../support/page-html";
import { expectNextAnswers, expectRouterRequestsForwarded, expectSameHead, islandScripts } from "../support/plain-record-pages";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, entity, listValue, row, songWorkKind, testSetType } from "../support/show-builder";
import { seedActors } from "../support/actors";
import { storedUpdate } from "../support/stored-updates";

// Explore and the home page's featured row and "Recently updated" (HSA-667) on the plain public
// server and on Next.js, on invented data: the same HTML inside <main> and the same head; with no
// script, every card is plain links; the Field Guide card follows the guide's chapters and is
// hidden when the guide is private; the old /hunter forwards to the guide. Next.js is the
// production build (`npm run build` first).

const db = getPrisma();
let servers: PlainServers;
let guideId: number;
const plainMain = async (path: string) => pageDocument(await servers.html(servers.plainOrigin, path)).querySelector("main")!;
const hrefs = (root: Element) => [...root.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
const GUIDE = "Invented opening.\n\n## The early years (1961-69)\n\nInvented text.\n\n## The road (1978-84)\n\nMore invented text.";

beforeAll(async () => {
  await resetDatabase(db);
  await seedActors();
  const bandId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [bandId, "Invented Band", "invented-band", true]);
  const workId = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [workId, "Invented Song", "invented-song", await songWorkKind()]);
  // One show with a recording, one with a setlist and none, one with neither.
  const taped = await addShow({ slug: "1978-06-02", year: 1978, month: 6, day: 2, bandId });
  const recording = await entity("RECORDING");
  await row("recordings", ["id", "showId", "recordingTypeId"], [recording, taped, await listValue("recording_types", "name", "SBD")]);
  const wanted = await addShow({ slug: "1978-05-02", year: 1978, month: 5, day: 2, bandId });
  await addSetlist(wanted, await testSetType("explore-page"), [{ workId }]);
  await addShow({ slug: "1979-01-02", year: 1979, month: 1, day: 2, bandId });
  await storedUpdate("NEW_SETLIST", new Date(Date.UTC(2026, 11, 1)), { show: wanted });
  await storedUpdate("SHOW_NOTES", new Date(Date.UTC(2026, 11, 2)), { show: wanted });
  guideId = await entity("GUIDE_PAGE");
  await row("guide_pages", ["id", "title", "body", "slug"], [guideId, "Invented Field Guide", GUIDE, "field-guide"]);
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

describe("the plain server draws Explore and the home page as Next.js does", () => {
  it("the same HTML inside <main> and the same head", async () => {
    for (const path of ["/explore", "/"]) {
      const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, path), servers.html(servers.plainOrigin, path)]);
      expect(fromPlain, path).not.toContain("/_next/");
      const nextMain = withoutReactIds(mainHtml(pageDocument(fromNext)));
      expect(nextMain.length, path).toBeGreaterThan(500);
      expect(withoutReactIds(mainHtml(pageDocument(fromPlain))), path).toBe(nextMain);
    }
    await expectSameHead(servers, ["/explore"]);
    const head = headFacts(pageDocument(await servers.html(servers.plainOrigin, "/explore")));
    expect(head.title).toBe("Explore – StillUnsung");
    expect(head.lines).toContain(`canonical=${servers.next.origin}/explore`);
  }, 120_000);

  it("the page is the plain server's; an RSC, _rsc or Next-Router request goes to Next.js", async () => {
    expect(await servers.answeredByPlain("/explore")).toBe(true);
    await expectRouterRequestsForwarded(servers, ["/explore"]);
  }, 60_000);
});

describe("Explore with no JavaScript", () => {
  it("the title, the Field Guide card with its eras, then Hunter on tape with its counts, Recent updates and Shows that weren't", async () => {
    const page = pageDocument(await servers.html(servers.plainOrigin, "/explore"));
    expect(islandScripts(page).filter((one) => !one.includes("search-box"))).toEqual([]);
    const main = page.querySelector("main")!;
    expect(main.querySelector("h1")?.textContent).toBe("Explore");
    expect([...main.querySelectorAll("h2")].map((h2) => h2.textContent)).toEqual(["Field Guide", "Hunter on tape", "Recent updates", "Shows that weren't"]);
    const guide = main.querySelector("section[aria-labelledby='featured-field-guide']")!;
    expect([...guide.querySelectorAll("ol li")].map((li) => [li.querySelector("a")?.getAttribute("href"), li.textContent])).toEqual([
      ["/guides/field-guide#the-early-years", "The early years1961–69"],
      ["/guides/field-guide#the-road", "The road1978–84"],
    ]);
    const tapes = main.querySelector("section[aria-labelledby='featured-tapes']")!;
    expect(tapes.textContent).toContain("1 show with a recording");
    expect(tapes.textContent).toContain("2 shows without one");
    expect(hrefs(main)).toEqual(expect.arrayContaining(["/guides/field-guide", "/tapes", "/tapes?view=setlist", "/updates", "/shows-that-werent"]));
  }, 60_000);

  it("the home page: the featured row after the welcome, and one Recently updated row per show with what changed", async () => {
    const main = await plainMain("/");
    const sections = [...main.querySelectorAll("section[aria-labelledby]")].map((section) => section.getAttribute("aria-labelledby"));
    expect(sections.indexOf("featured-field-guide")).toBeLessThan(sections.indexOf("featured-tapes"));
    expect(sections.indexOf("featured-tapes")).toBeLessThan(sections.indexOf("recently-updated"));
    expect(sections).not.toContain("recently-added");
    const updated = main.querySelector("section[aria-labelledby='recently-updated']")!;
    const rows = [...updated.querySelectorAll("li.show-row")];
    expect(rows).toHaveLength(1);
    expect(rows[0].querySelector("a")?.getAttribute("href")).toBe("/shows/1978-05-02");
    expect(rows[0].querySelector(".row-marks")?.textContent).toBe("Show notes, new setlist");
    expect(hrefs(updated)).toContain("/updates");
  }, 60_000);

  it("hides the Field Guide card when the guide is private, on both pages", async () => {
    await db.entity.update({ where: { id: guideId }, data: { isPublic: false } });
    try {
      for (const path of ["/explore", "/"]) {
        const main = await plainMain(path);
        expect(main.querySelector("section[aria-labelledby='featured-field-guide']"), path).toBeNull();
        expect(main.querySelector("section[aria-labelledby='featured-tapes']"), path).not.toBeNull();
        expect(hrefs(main), path).not.toContain("/guides/field-guide");
      }
    } finally {
      await db.entity.update({ where: { id: guideId }, data: { isPublic: true } });
    }
  }, 60_000);
});

describe("the old /hunter", () => {
  it("forwards to the Field Guide for good, in one step, through Next.js", async () => {
    await expectNextAnswers(servers, [["/hunter", 301]], "/guides/field-guide");
  }, 60_000);
});
