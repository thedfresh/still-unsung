// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startPlainAlone, type PlainAlone } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { seedPublicSongs, type PublicSongFixture } from "../support/public-song-seed";
import { resetDatabase } from "../support/reset-database";

// `/llms.txt` and the markdown copies of a show and a song (HSA-654), on the plain server alone,
// on invented data: what a copy holds, what it never holds, its headers, and its 404 and 301.

const db = getPrisma();
let fixture: PublicSongFixture;
let plain: PlainAlone;

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedPublicSongs();
  const main = await db.work.findFirstOrThrow({ where: { slug: fixture.slugs.main } });
  await db.address.create({ data: { path: `/songs/old-${fixture.tag}`, entity: { connect: { id: main.id } } } });
  plain = await startPlainAlone();
}, 120_000);

afterAll(async () => {
  await plain?.stop();
  await resetDatabase(db);
});

const get = (path: string) => fetch(`${plain.origin}${path}`, { redirect: "manual" });

describe("llms.txt", () => {
  it("says what the archive is and its license, and lists the key pages", async () => {
    const response = await get("/llms.txt");
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).toContain("# StillUnsung");
    expect(text).toContain("CC BY 4.0");
    expect(text).toContain(`${plain.origin}/songs`);
    expect(text).toContain(`${plain.origin}/shows`);
    expect(text).toContain(`${plain.origin}/tapes-wanted`);
    for (const secret of fixture.secret) expect(text).not.toContain(secret);
  });
});

describe("the markdown copy of a song", () => {
  it("holds the title, the counts and the shows with their addresses, and ends with the license and the address to cite", async () => {
    const response = await get(`/songs/${fixture.slugs.main}.md`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(response.headers.get("x-robots-tag")).toBe("noindex");
    expect(response.headers.get("link")).toBe(`<${plain.origin}/songs/${fixture.slugs.main}>; rel="canonical"`);
    const text = await response.text();
    expect(text).toContain(`# ${fixture.titles.main}`);
    expect(text).toContain("## Shows");
    expect(text).toContain(`${plain.origin}/shows/${fixture.showSlugs[0]}`);
    expect(text).toContain("License:");
    expect(text).toContain(`${plain.origin}/songs/${fixture.slugs.main}`);
    for (const secret of fixture.secret) expect(text).not.toContain(secret);
    expect(text).not.toContain(`/shows/${fixture.showSlugs[5]}`);
  });

  it("is named by the HTML page", async () => {
    const html = await (await get(`/songs/${fixture.slugs.main}`)).text();
    expect(html).toContain(`rel="alternate" type="text/markdown" href="${plain.origin}/songs/${fixture.slugs.main}.md"`);
  });
});

describe("the markdown copy of a show", () => {
  it("holds the setlist with its titles, and is named by the HTML page", async () => {
    const response = await get(`/shows/${fixture.showSlugs[0]}.md`);
    expect(response.status).toBe(200);
    expect(response.headers.get("link")).toBe(`<${plain.origin}/shows/${fixture.showSlugs[0]}>; rel="canonical"`);
    const text = await response.text();
    expect(text).toContain("## Setlist");
    expect(text).toContain(fixture.titles.main);
    expect(text).toContain("License:");
    for (const secret of fixture.secret) expect(text).not.toContain(secret);
    const html = await (await get(`/shows/${fixture.showSlugs[0]}`)).text();
    expect(html).toContain(`rel="alternate" type="text/markdown" href="${plain.origin}/shows/${fixture.showSlugs[0]}.md"`);
  });
});

describe("a path with no public record", () => {
  it("answers 404 for an unknown song and show, and for a private show", async () => {
    for (const path of ["/songs/no-such-song.md", "/shows/no-such-show.md", `/shows/${fixture.showSlugs[5]}.md`, "/shows/1978.md"]) {
      const response = await get(path);
      expect(response.status, path).toBe(404);
      expect(response.headers.get("x-robots-tag")).toBe("noindex");
    }
  });

  it("forwards an old song address to the new markdown address", async () => {
    const response = await get(`/songs/old-${fixture.tag}.md`);
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(`/songs/${fixture.slugs.main}.md`);
  });
});
