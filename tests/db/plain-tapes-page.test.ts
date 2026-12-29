// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { headFacts, mainHtml, pageDocument } from "../support/page-html";
import { expectNextAnswers, expectRouterRequestsForwarded, expectSameHead, islandScripts } from "../support/plain-record-pages";
import { query } from "../support/auth-fixtures";
import { seedRealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, entity, listValue, row, songWorkKind, testSetType } from "../support/show-builder";

// "Hunter on tape" (HSA-666) on the plain public server and on Next.js, on invented data: the same
// HTML inside <main> and the same head for each view, the title, the tabs with their counts, the
// recordings, the decades, the year groups, the rows and the notes, with no script; the old
// address; then the page's size and time on the generated archive of the real size. Next.js is the
// production build (`npm run build` first).

const db = getPrisma();
let servers: PlainServers;
const PATHS = ["/tapes", "/tapes?view=setlist", "/tapes?view=none"];
const plainMain = async (path: string) => pageDocument(await servers.html(servers.plainOrigin, path)).querySelector("main")!;
const hrefs = (main: Element) => [...main.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
const tabs = (main: Element) => [...main.querySelectorAll("nav[aria-label='Views of the page'] a")];

beforeAll(async () => {
  await resetDatabase(db);
  const kind = await songWorkKind();
  const setType = await testSetType("tapes-page");
  const workId = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [workId, "Invented Song", "invented-song", kind]);
  const bandId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [bandId, "Invented Band", "invented-band", true]);
  // The setlist view, with a public note in Markdown.
  const wanted = await addShow({ slug: "1978-05-02", year: 1978, month: 5, day: 2, bandId });
  await addSetlist(wanted, setType, [{ workId }, { workId }]);
  await db.showTapeWant.create({ data: { showId: wanted, choice: "AUTOMATIC", note: "Ask **Invented Taper**.", reason: "Invented private reason" } });
  // A second decade in the setlist view.
  const early = await addShow({ slug: "1965-03-02", year: 1965, month: 3, day: 2, bandId });
  await addSetlist(early, setType, [{ workId }]);
  // The Recordings view: a type, a taper and an archive item.
  const taped = await addShow({ slug: "1978-06-02", year: 1978, month: 6, day: 2, bandId });
  await addSetlist(taped, setType, [{ workId }]);
  const taper = await entity("PERSON");
  await row("people", ["id", "name", "key", "slug"], [taper, "Invented Taper", "invented-taper", "invented-taper"]);
  const recording = await entity("RECORDING");
  await row("recordings", ["id", "showId", "recordingTypeId", "taperId"], [recording, taped, await listValue("recording_types", "name", "SBD"), taper]);
  const archive = await listValue("link_systems", "name", "Live Music Archive", { purpose: "LISTEN", urlTemplate: "https://archive.org/details/{value}" });
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, 'invented1978-06-02.sbd.flac16', now())`, [recording, archive]);
  // A date and no setlist: the last view.
  await addShow({ slug: "1979-01-02", year: 1979, month: 1, day: 2, bandId });
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  await resetDatabase(db);
});

describe("the plain server draws the tapes page as Next.js does", () => {
  it("the same HTML inside <main> and the same head, for each view", async () => {
    for (const path of PATHS) {
      const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, path), servers.html(servers.plainOrigin, path)]);
      expect(fromPlain, path).not.toContain("/_next/");
      const nextMain = mainHtml(pageDocument(fromNext));
      expect(nextMain.length, path).toBeGreaterThan(500);
      expect(mainHtml(pageDocument(fromPlain)), path).toBe(nextMain);
    }
    await expectSameHead(servers, PATHS);
  }, 120_000);

  it("indexes the Recordings and the setlist view, not the last one, each with its own canonical address", async () => {
    const head = async (path: string) => headFacts(pageDocument(await servers.html(servers.plainOrigin, path))).lines;
    const robots = (lines: string[]) => lines.find((line) => line.startsWith("robots=")) ?? "";
    for (const path of PATHS) {
      const lines = await head(path);
      expect(lines, path).toContain(`canonical=${servers.next.origin}${path}`);
      if (path.endsWith("none")) expect(robots(lines)).toContain("noindex");
      else expect(robots(lines), path).not.toContain("noindex");
    }
    expect(headFacts(pageDocument(await servers.html(servers.plainOrigin, "/tapes"))).title).toBe("Hunter on tape – StillUnsung");
  }, 60_000);
});

describe("the tapes page with no JavaScript", () => {
  it("the Recordings view: the title, the three tabs with their counts, the row, its recording and its taper", async () => {
    const page = pageDocument(await servers.html(servers.plainOrigin, "/tapes"));
    expect(islandScripts(page).filter((one) => !one.includes("search-box"))).toEqual([]);
    const main = page.querySelector("main")!;
    expect(main.querySelector("h1")?.textContent).toBe("Hunter on tape");
    expect(tabs(main).map((tab) => [tab.textContent, tab.getAttribute("href"), tab.getAttribute("aria-current")])).toEqual([
      ["Recordings 1 show", "/tapes", "page"],
      ["Setlist, no recording 2 shows", "/tapes?view=setlist", null],
      ["No setlist or recording 1 show", "/tapes?view=none", null],
    ]);
    const text = main.textContent ?? "";
    expect(text).toContain("1978-06-02");
    expect(text).toContain("1 recording");
    expect(text).not.toContain("1978-05-02");
    const link = main.querySelector("a[href='https://archive.org/details/invented1978-06-02.sbd.flac16']:not([aria-hidden])")!;
    expect(link.textContent).toBe("invented1978-06-02.sbd.flac16 (opens another site in a new window)");
    expect(link.getAttribute("target")).toBe("_blank");
    const line = link.closest("li")!;
    expect(line.textContent).toContain("soundboard recording");
    expect(line.textContent).toContain("taped by Invented Taper");
    // The recording's line sits inside the show's row, in line with the place.
    expect(line.parentElement?.className).toBe("row-recordings");
    expect(line.parentElement?.closest("li")?.className).toContain("show-row");
  }, 60_000);

  it("the setlist view: the decades, the rows by year, the setlist link and the note", async () => {
    const main = await plainMain("/tapes?view=setlist");
    const text = main.textContent ?? "";
    // The same song twice is one song, as on the show page.
    expect(text).toContain("1 song: the setlist of 1978-05-02");
    expect(text).not.toContain("1978-06-02");
    expect(text).not.toContain("Invented private reason");
    // No show is marked "A tape is known to exist": no section heading (HSA-646).
    expect(text).not.toContain("Tapes we know exist");
    expect(main.querySelector("li strong")?.textContent).toBe("Invented Taper");
    const decades = [...main.querySelectorAll("nav[aria-label='Decades'] a")].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(decades).toEqual([["1960s", "#d1960"], ["1970s", "#d1970"]]);
    expect(main.querySelector("#d1970 h2 a")?.getAttribute("href")).toBe("/shows/1978");
    expect(hrefs(main)).toEqual(expect.arrayContaining(["/shows/1978", "/shows/1978-05-02", "/shows/1965"]));
  }, 60_000);

  it("the last view: the show with no setlist says so, under its year", async () => {
    const main = await plainMain("/tapes?view=none");
    const text = main.textContent ?? "";
    expect(text).toContain("No setlist known");
    expect(hrefs(main)).toEqual(expect.arrayContaining(["/shows/1979", "/shows/1979-01-02"]));
    expect(tabs(main).find((tab) => tab.getAttribute("aria-current") === "page")?.getAttribute("href")).toBe("/tapes?view=none");
  }, 60_000);

  it("forwards the old address for good, with its query, and the old ?list=dated opens the last view", async () => {
    await expectNextAnswers(servers, [["/tapes-wanted", 301]], "/tapes");
    const response = await fetch(`${servers.plainOrigin}/tapes-wanted?list=dated`, { redirect: "manual" });
    await response.text();
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toMatch(/\/tapes\?list=dated$/);
    const main = await plainMain("/tapes?list=dated");
    expect(tabs(main).find((tab) => tab.getAttribute("aria-current") === "page")?.getAttribute("href")).toBe("/tapes?view=none");
  }, 60_000);

  it("shows the guide page `tapes-wanted` as the introduction once it exists, under the fixed title, and its /guides address goes to the page", async () => {
    const { id } = await db.entity.create({ data: { kind: "GUIDE_PAGE", isPublic: true } });
    await db.guidePage.create({ data: { id, title: "Tapes we're looking for", body: "Invented introduction. See [the shows](/shows).", slug: "tapes-wanted" } });
    const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, "/tapes"), servers.html(servers.plainOrigin, "/tapes")]);
    expect(mainHtml(pageDocument(fromPlain))).toBe(mainHtml(pageDocument(fromNext)));
    const main = pageDocument(fromPlain).querySelector("main")!;
    expect(main.textContent).toContain("Invented introduction.");
    expect([...main.querySelectorAll("h1")].map((h1) => h1.textContent)).toEqual(["Hunter on tape"]);
    await expectNextAnswers(servers, [["/guides/tapes-wanted", 301]], "/tapes");
  }, 60_000);

  it("draws \"Tapes we know exist\" first in the setlist view only, on both servers, without the private reason (HSA-646)", async () => {
    const known = await addShow({ slug: "1977-01-02", year: 1977, month: 1, day: 2 });
    await db.showTapeWant.create({ data: { showId: known, choice: "AUTOMATIC", tapeKnown: true, note: "Invented public note of a known tape.", reason: "Invented private reason of a known tape" } });
    const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, "/tapes?view=setlist"), servers.html(servers.plainOrigin, "/tapes?view=setlist")]);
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
    // The tab counts the whole view, the section too.
    expect(tabs(main)[1].textContent).toBe("Setlist, no recording 3 shows");
    for (const path of ["/tapes", "/tapes?view=none"]) expect((await plainMain(path)).querySelector("section[aria-labelledby='tapes-known']"), path).toBeNull();
  }, 60_000);
});

describe("the requests the plain server leaves to Next.js", () => {
  it("the page is the plain server's; an RSC, _rsc or Next-Router request goes to Next.js", async () => {
    expect(await servers.answeredByPlain("/tapes")).toBe(true);
    expect(await servers.answeredByPlain("/tapes?view=none&utm_source=x")).toBe(true);
    expect(await servers.answeredByPlain("/tapes-wanted")).toBe(false);
    await expectRouterRequestsForwarded(servers, ["/tapes"]);
  }, 60_000);
});

describe("the page's size and time on an archive of the real size", () => {
  it("draws each view of the generated archive", async () => {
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
      const rows = main.querySelectorAll("li.show-row").length;
      const text = (main.textContent ?? "").replace(/\s+/g, " ").length;
      console.log(`${path}: ${rows} rows, ${html.length} bytes of HTML, ${(html.length / text).toFixed(1)} bytes per byte of text, best of 5 ${Math.min(...times).toFixed(0)} ms`);
      // Every generated show has a setlist, so the last view is empty here.
      if (!path.endsWith("none")) expect(rows).toBeGreaterThan(200);
      // A loose bound for a shared CI machine; the pull request gives the measured time.
      expect(Math.min(...times)).toBeLessThan(3000);
    }
  }, 300_000);
});
