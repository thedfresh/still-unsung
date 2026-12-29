// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startPlainServers, type PlainServers } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { headFacts, mainHtml, pageDocument } from "../support/page-html";
import { expectNextAnswers, expectRouterRequestsForwarded, expectSameHead, islandScripts } from "../support/plain-record-pages";
import { ARCHIVE_LINK_SYSTEM } from "@/lib/recordings/archive-links";
import { resetDatabase } from "../support/reset-database";
import { addNote, addShow } from "../support/show-builder";

// The plain public server's text pages (HSA-612): /about, /credits, /contact, /guides/<slug>,
// /shows-that-werent and /gone, against Next.js's, on invented data. The same HTML inside <main>,
// the same head and status, no script and no island, and the requests it leaves to Next.js.
// Next.js is the production build (`npm run build` first).

const db = getPrisma();
let servers: PlainServers;
let savedEmail: string | undefined;
const plainPage = async (path: string) => pageDocument(await servers.html(servers.plainOrigin, path));

async function addGuidePage(slug: string, body: string, isPublic = true): Promise<void> {
  const { id } = await db.entity.create({ data: { kind: "GUIDE_PAGE", isPublic } });
  await db.guidePage.create({ data: { id, title: `Invented ${slug}`, body, slug } });
}

beforeAll(async () => {
  await resetDatabase(db);
  await addGuidePage("getting-started", "Start here. See [the shows](/shows) too.\n\nA second paragraph.");
  // A guide with blocks (HSA-57): the textbook layout, a recording that is public and further study.
  const textbookShow = await addShow({ slug: "1981-06-02", year: 1981, month: 6, day: 2 });
  const recordingId = (await db.entity.create({ data: { kind: "RECORDING" } })).id;
  await db.recording.create({ data: { id: recordingId, showId: textbookShow } });
  const archive = await db.linkSystem.upsert({ where: { name: ARCHIVE_LINK_SYSTEM }, update: {}, create: { name: ARCHIVE_LINK_SYSTEM, purpose: "LISTEN", urlTemplate: "https://archive.org/details/{value}" } });
  await db.externalId.create({ data: { entityId: recordingId, linkSystemId: archive.id, value: "invented.item" } });
  await addGuidePage("textbook", "Opening.\n\n## First Years (1981-1984)\n\nInvented prose.\n\n```listen\n[[1981-06-02]] invented.item\nInvented reason.\n```\n\n```deeper\nRead: [An essay](https://example.org/essay), a site\n```\n");
  await addGuidePage("credits", "Thanks to Invented Helper.");
  await addGuidePage("private-guide", "Invented private text.", false);
  const canceled = await addShow({ slug: "1980-03-01", year: 1980, month: 3, day: 1, status: "CANCELED" });
  await addNote("Called off for rain.", true, canceled);
  await addShow({ slug: "1979-05-01", year: 1979, month: 5, day: 1, status: "SPURIOUS" });
  // The servers read the setting at request time: Next.js (a child process) and the plain server.
  savedEmail = process.env.CONTACT_EMAIL;
  process.env.CONTACT_EMAIL = "invented@example.org";
  servers = await startPlainServers();
}, 120_000);

afterAll(async () => {
  await servers?.stop();
  if (savedEmail === undefined) delete process.env.CONTACT_EMAIL;
  else process.env.CONTACT_EMAIL = savedEmail;
  await resetDatabase(db);
});

const PATHS = ["/about", "/credits", "/contact", "/guides/getting-started", "/guides/textbook", "/shows-that-werent", "/gone"];

describe("the plain server draws the text pages as Next.js does", () => {
  it("the same HTML inside <main>, and the same status", async () => {
    for (const path of PATHS) {
      // `html` checks the status 200 on both servers (/gone is 200 on Next.js: the proxy adds the 410).
      const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, path), servers.html(servers.plainOrigin, path)]);
      expect(fromPlain, path).not.toContain("/_next/");
      const nextMain = mainHtml(pageDocument(fromNext));
      expect(nextMain.length, path).toBeGreaterThan(100);
      expect(mainHtml(pageDocument(fromPlain)), path).toBe(nextMain);
    }
  }, 120_000);

  it("the about page shows the guide page `about` once it exists", async () => {
    await addGuidePage("about", "Invented about text.");
    const [fromNext, fromPlain] = await Promise.all([servers.html(servers.next.origin, "/about"), servers.html(servers.plainOrigin, "/about")]);
    expect(mainHtml(pageDocument(fromPlain))).toContain("Invented about text.");
    expect(mainHtml(pageDocument(fromPlain))).toBe(mainHtml(pageDocument(fromNext)));
  }, 60_000);

  it("the same title, description, canonical, robots, og: lines and JSON-LD", async () => {
    await expectSameHead(servers, PATHS);
    const gone = headFacts(await plainPage("/gone"));
    expect(gone.lines.find((line) => line.startsWith("robots="))).toContain("noindex");
  }, 120_000);
});

describe("the text pages need no JavaScript", () => {
  it("each page holds its content and links in the HTML, with no script and no /_next/ reference", async () => {
    for (const path of PATHS) {
      const page = await plainPage(path);
      // Only the site-wide island (the search box) loads; a page of text has no island of its own.
      expect(islandScripts(page).filter((one) => !one.includes("search-box")), path).toEqual([]);
      expect(page.documentElement.outerHTML, path).not.toContain("/_next/");
      const outside = [...page.querySelectorAll("a[href^='http']")];
      expect(outside.length, path).toBeGreaterThan(0);
      expect(outside.filter((link) => link.getAttribute("target") !== "_blank").map((link) => link.getAttribute("href")), path).toEqual([]);
    }
    const contact = (await plainPage("/contact")).querySelector("main")!;
    expect(contact.querySelector('a[href="mailto:invented@example.org"]')).not.toBeNull();
    const credits = (await plainPage("/credits")).querySelector("main")!;
    expect(credits.textContent).toContain("Thanks to Invented Helper.");
    expect([...credits.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"))).toContain("/contact");
    const guide = (await plainPage("/guides/getting-started")).querySelector("main")!;
    expect(guide.textContent).toContain("A second paragraph.");
    expect([...guide.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"))).toContain("/shows");
    const textbook = (await plainPage("/guides/textbook")).querySelector("main")!;
    expect(textbook.textContent).toContain("Invented reason.");
    const listen = textbook.querySelector('a[href="https://archive.org/details/invented.item"]')!;
    expect([listen.getAttribute("target"), listen.getAttribute("rel")]).toEqual(["_blank", "noopener noreferrer"]);
    expect(textbook.querySelector("iframe")).toBeNull();
    const werent = (await plainPage("/shows-that-werent")).querySelector("main")!;
    expect(werent.textContent).toContain("Called off for rain.");
    expect(werent.textContent).toContain("Spurious");
    expect([...werent.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"))).toContain("/shows/1980-03-01");
  }, 60_000);
});

describe("the requests the plain server leaves to Next.js", () => {
  it("an unknown guide, a private guide and /guides/about go to Next.js, with its 404 and 301", async () => {
    await expectNextAnswers(
      servers,
      [
        ["/guides/no-such-guide", 404],
        ["/guides/private-guide", 404],
        ["/guides/about", 301],
      ],
      "/about",
    );
  }, 60_000);

  it("an RSC, _rsc or Next-Router request goes to Next.js; a session cookie changes nothing", async () => {
    await expectRouterRequestsForwarded(servers, PATHS);
  }, 60_000);

  it("a public guide page is drawn by the plain server", async () => {
    expect(await servers.answeredByPlain("/guides/getting-started")).toBe(true);
  }, 60_000);
});
