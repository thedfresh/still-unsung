// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { headFacts, mainHtml, pageDocument } from "../support/page-html";
import { expectNextAnswers, expectRouterRequestsForwarded, expectSameHead, islandScripts } from "../support/plain-record-pages";
import { query } from "../support/auth-fixtures";
import { seedRealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, entity, row, songWorkKind, testSetType } from "../support/show-builder";

// "Tapes we're looking for" (HSA-627) on the plain public server and on Next.js, on invented data:
// the same HTML inside <main> and the same head, the title, the count line, the toggle, the year
// groups, the rows and the notes, with no script; then the page's size and time on the generated
// archive of the real size. Next.js is the production build (`npm run build` first).

const db = getPrisma();
let servers: PlainServers;
const PATHS = ["/tapes-wanted", "/tapes-wanted?list=dated"];
const plainMain = async (path: string) => pageDocument(await servers.html(servers.plainOrigin, path)).querySelector("main")!;
const hrefs = (main: Element) => [...main.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));

beforeAll(async () => {
  await resetDatabase(db);
  const kind = await songWorkKind();
  const setType = await testSetType("tapes-page");
  const workId = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [workId, "Invented Song", "invented-song", kind]);
  const bandId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [bandId, "Invented Band", "invented-band", true]);
  // On the setlist list, with a public note in Markdown.
  const wanted = await addShow({ slug: "1978-05-02", year: 1978, month: 5, day: 2, bandId });
  await addSetlist(wanted, setType, [{ workId }, { workId }]);
  await db.showTapeWant.create({ data: { showId: wanted, choice: "AUTOMATIC", note: "Ask **Invented Taper**.", reason: "Invented private reason" } });
  // A public recording takes a show off both lists.
  const taped = await addShow({ slug: "1978-06-02", year: 1978, month: 6, day: 2, bandId });
  await addSetlist(taped, setType, [{ workId }]);
  await row("recordings", ["id", "showId"], [await entity("RECORDING"), taped]);
  // A date and no setlist: on the dated list only.
  await addShow({ slug: "1979-01-02", year: 1979, month: 1, day: 2, bandId });
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

describe("the plain server draws the tapes page as Next.js does", () => {
  it("the same HTML inside <main> and the same head, for both lists", async () => {
    for (const path of PATHS) {
      const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, path), servers.html(servers.plainOrigin, path)]);
      expect(fromPlain, path).not.toContain("/_next/");
      const nextMain = mainHtml(pageDocument(fromNext));
      expect(nextMain.length, path).toBeGreaterThan(500);
      expect(mainHtml(pageDocument(fromPlain)), path).toBe(nextMain);
    }
    await expectSameHead(servers, PATHS);
  }, 120_000);

  it("indexes the setlist list and not the toggle's list, each with its own canonical address", async () => {
    const head = async (path: string) => headFacts(pageDocument(await servers.html(servers.plainOrigin, path))).lines;
    const robots = (lines: string[]) => lines.find((line) => line.startsWith("robots=")) ?? "";
    const main = await head("/tapes-wanted");
    expect(main).toContain(`canonical=${servers.next.origin}/tapes-wanted`);
    expect(robots(main)).not.toContain("noindex");
    const dated = await head("/tapes-wanted?list=dated");
    expect(dated).toContain(`canonical=${servers.next.origin}/tapes-wanted?list=dated`);
    expect(robots(dated)).toContain("noindex");
  }, 60_000);
});

describe("the tapes page with no JavaScript", () => {
  it("the setlist list: the title, no introduction, the count line, the toggle, the year, the row and its note", async () => {
    const page = pageDocument(await servers.html(servers.plainOrigin, "/tapes-wanted"));
    expect(islandScripts(page).filter((one) => !one.includes("search-box"))).toEqual([]);
    const main = page.querySelector("main")!;
    expect(main.querySelector("h1")?.textContent).toBe("Tapes we're looking for");
    const text = main.textContent ?? "";
    expect(text).toContain("1 show has a known setlist but no recording we know of.");
    // The same song twice is one song, as on the show page.
    expect(text).toContain("1 song: the setlist of 1978-05-02");
    expect(text).not.toContain("1978-06-02");
    expect(text).not.toContain("1979");
    expect(text).not.toContain("Invented private reason");
    // No show is marked "A tape is known to exist": no section heading (HSA-646).
    expect(text).not.toContain("Tapes we know exist");
    expect(main.querySelector("strong")?.textContent).toBe("1 show");
    expect(main.querySelector("li strong")?.textContent).toBe("Invented Taper");
    const toggle = [...main.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/tapes-wanted?list=dated");
    expect(toggle?.textContent).toBe("See all 2 shows without a recording");
    expect(hrefs(main)).toEqual(expect.arrayContaining(["/shows/1978", "/shows/1978-05-02"]));
    expect(main.querySelector("h2 a")?.getAttribute("href")).toBe("/shows/1978");
  }, 60_000);

  it("the dated list: the show with no setlist says so, under its year, and the toggle goes back", async () => {
    const main = await plainMain("/tapes-wanted?list=dated");
    const text = main.textContent ?? "";
    expect(text).toContain("2 shows have a date but no recording we know of.");
    expect(text).toContain("No setlist known");
    expect(hrefs(main)).toEqual(expect.arrayContaining(["/shows/1979", "/shows/1979-01-02", "/tapes-wanted"]));
    const toggle = [...main.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/tapes-wanted");
    expect(toggle?.textContent).toBe("See only the 1 show with a known setlist");
  }, 60_000);

  it("shows the guide page `tapes-wanted` as the introduction once it exists, and its /guides address goes to the page", async () => {
    const { id } = await db.entity.create({ data: { kind: "GUIDE_PAGE", isPublic: true } });
    await db.guidePage.create({ data: { id, title: "Tapes we're looking for", body: "Invented introduction. See [the shows](/shows).", slug: "tapes-wanted" } });
    const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, "/tapes-wanted"), servers.html(servers.plainOrigin, "/tapes-wanted")]);
    expect(mainHtml(pageDocument(fromPlain))).toBe(mainHtml(pageDocument(fromNext)));
    const main = pageDocument(fromPlain).querySelector("main")!;
    expect(main.textContent).toContain("Invented introduction.");
    expect(main.querySelectorAll("h1")).toHaveLength(1);
    await expectNextAnswers(servers, [["/guides/tapes-wanted", 301]], "/tapes-wanted");
  }, 60_000);

  it("draws \"Tapes we know exist\" above the list for a marked show, on both servers, in both lists, without the private reason (HSA-646)", async () => {
    const known = await addShow({ slug: "1977-01-02", year: 1977, month: 1, day: 2 });
    await db.showTapeWant.create({ data: { showId: known, choice: "AUTOMATIC", tapeKnown: true, note: "Invented public note of a known tape.", reason: "Invented private reason of a known tape" } });
    for (const path of PATHS) {
      const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, path), servers.html(servers.plainOrigin, path)]);
      expect(mainHtml(pageDocument(fromPlain))).toBe(mainHtml(pageDocument(fromNext)));
      const main = pageDocument(fromPlain).querySelector("main")!;
      const section = main.querySelector("section[aria-labelledby='tapes-known']")!;
      expect(section.querySelector("h2")?.textContent).toBe("Tapes we know exist1 show");
      expect(section.textContent).toContain("Invented public note of a known tape.");
      expect(section.textContent).toContain("No setlist known");
      // The section is first, and the show is in it only.
      expect(main.querySelector("section")).toBe(section);
      expect(main.querySelectorAll("a[href='/shows/1977-01-02']")).toHaveLength(1);
      expect(main.textContent).not.toContain("Invented private reason of a known tape");
    }
    // The count line still counts only the list below the section.
    expect((await plainMain("/tapes-wanted")).textContent).toContain("1 show has a known setlist but no recording we know of.");
  }, 60_000);
});

describe("the requests the plain server leaves to Next.js", () => {
  it("the page is the plain server's; an RSC, _rsc or Next-Router request goes to Next.js", async () => {
    expect(await servers.answeredByPlain("/tapes-wanted")).toBe(true);
    expect(await servers.answeredByPlain("/tapes-wanted?list=dated&utm_source=x")).toBe(true);
    await expectRouterRequestsForwarded(servers, ["/tapes-wanted"]);
  }, 60_000);
});

describe("the page's size and time on an archive of the real size", () => {
  it("draws the dated list of the generated archive", async () => {
    await resetDatabase(db);
    await seedRealisticArchive();
    // About half the shows have a public recording, as in the real archive (as in tests/db/tapes-wanted.test.ts).
    await query(`
      WITH s AS (SELECT id, row_number() OVER (ORDER BY id) AS n FROM shows WHERE id % 2 = 0),
           e AS (INSERT INTO entities (kind) SELECT 'RECORDING'::"EntityKind" FROM s RETURNING id),
           en AS (SELECT id, row_number() OVER (ORDER BY id) AS n FROM e)
      INSERT INTO recordings (id, "showId", "updatedAt") SELECT en.id, s.id, now() FROM en JOIN s USING (n)`);
    await query("ANALYZE");
    for (const path of PATHS) {
      await servers.html(servers.plainOrigin, path);
      const times: number[] = [];
      let html = "";
      for (let i = 0; i < 5; i += 1) {
        const start = performance.now();
        html = await servers.html(servers.plainOrigin, path);
        times.push(performance.now() - start);
      }
      const main = pageDocument(html).querySelector("main")!;
      const rows = main.querySelectorAll("li").length;
      const text = (main.textContent ?? "").replace(/\s+/g, " ").length;
      console.log(`${path}: ${rows} rows, ${html.length} bytes of HTML, ${(html.length / text).toFixed(1)} bytes per byte of text, best of 5 ${Math.min(...times).toFixed(0)} ms`);
      expect(rows).toBeGreaterThan(path.includes("dated") ? 300 : 0);
      // A loose bound for a shared CI machine; the pull request gives the measured time.
      expect(Math.min(...times)).toBeLessThan(3000);
    }
  }, 300_000);
});
