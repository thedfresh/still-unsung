import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getPublicShow, getPublicShowEvidence } from "@/lib/data/public/show";
import { loadShowCredits } from "@/lib/data/public/show-credits-queries";
import { getPrisma } from "@/lib/db";
import { creditText } from "@/lib/shows/sources-box";
import { query } from "../support/auth-fixtures";
import { entity, listValue, row } from "../support/show-builder";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { seedPublicShow, type PublicShowFixture } from "../support/public-show-seed";

// The Complete view's Sources box (HSA-634): what its read selects, and what it never reads.

const db = getPrisma();
const counter = queryCounter();
let fixture: PublicShowFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicShow();
});

afterAll(async () => {
  await counter.client.$disconnect();
});

async function source(title: string, isPublic: boolean, kind: string, extra: { sourceUrl?: string; extractedText?: string; zoteroData?: object } = {}): Promise<number> {
  const kindId = await listValue("source_kinds", "name", kind);
  const id = await entity("SOURCE", isPublic);
  await row(
    "sources",
    ["id", "key", "title", "sourceKindId", "sourceUrl", "extractedText", "zoteroData"],
    [id, `key-${id}`, title, kindId, extra.sourceUrl ?? null, extra.extractedText ?? null, extra.zoteroData ? JSON.stringify(extra.zoteroData) : null],
  );
  return id;
}

async function cite(entityId: number, sourceId: number, aspect: string | null, extra: { place?: string; note?: string; excerpt?: string; via?: number } = {}): Promise<void> {
  await query(
    `INSERT INTO citations ("entityId", "sourceId", aspect, place, note, excerpt, "viaSourceId", "updatedAt") VALUES ($1, $2, $3::"CitationAspect", $4, $5, $6, $7, now())`,
    [entityId, sourceId, aspect, extra.place ?? null, extra.note ?? null, extra.excerpt ?? null, extra.via ?? null],
  );
}

const boxText = (show: { sourcesBox: { label: string | null; credits: Parameters<typeof creditText>[0][] }[] }) =>
  show.sourcesBox.map((line) => `${line.label ? `${line.label}: ` : ""}${line.credits.map(creditText).join(" · ")}`);

describe("the Sources box read", () => {
  it("credits a private GDSets image by its kind and page, and never selects its title, address, text, Zotero data, note or excerpt", async () => {
    // Only the GDSets image is the show's source: the fixture's own show citations are taken off.
    await query(`DELETE FROM citations WHERE "entityId" = $1`, [fixture.showId]);
    const secret = {
      title: "SECRET-IMAGE-TITLE-q7",
      url: "https://images.example.test/SECRET-IMAGE-URL-q7.jpg",
      text: "SECRET-IMAGE-TEXT-q7",
      zotero: "SECRET-ZOTERO-q7",
      note: "SECRET-CITATION-NOTE-q7",
      excerpt: "SECRET-CITATION-EXCERPT-q7",
    };
    const page = "https://www.gdsets.com/1982-06-11-test.htm";
    const image = await source(secret.title, false, "poster", { sourceUrl: secret.url, extractedText: secret.text, zoteroData: { blogTitle: secret.zotero, key: secret.zotero } });
    await cite(fixture.showId, image, "SHOW_DATE", { place: page, note: secret.note, excerpt: secret.excerpt });
    await cite(fixture.showId, image, "SHOW_PLACE", { place: page, note: secret.note, excerpt: secret.excerpt });
    // A private source whose place is not a GDSets page gives nothing, not even its kind.
    const other = await source("SECRET-OTHER-TITLE-q7", false, "SECRET-OTHER-KIND-q7");
    await cite(fixture.showId, other, null, { place: "SECRET-OTHER-PLACE-q7" });

    counter.reset();
    const rows = await loadShowCredits(counter.client, fixture.showId);
    const sql = counter.queries().join("\n");
    // The branch of the private sources joins a source only for its kind: only the public branch selects a title, an address or Zotero data.
    for (const column of ["'title'", "'sourceUrl'", "'zoteroData'"]) expect(sql.split(column).length - 1, column).toBe(1);
    for (const column of ['"note"', '"excerpt"', '"extractedText"']) expect(sql, column).not.toContain(column);
    for (const value of [...Object.values(secret), "SECRET-OTHER"]) expect(JSON.stringify(rows), value).not.toContain(value);

    const show = (await getPublicShow(fixture.slug, db))!;
    expect(boxText(show)[0]).toBe("Date/Venue: Poster on GDSets");
    expect(show.sourcesBox[0].credits[0].parts[0].href).toBe(page);
    for (const value of [...Object.values(secret), "SECRET-OTHER"]) expect(JSON.stringify(show), value).not.toContain(value);
  });

  it("names a public blog post by its blog and author, with a link to the post and to the author's page only when they have one", async () => {
    await query(`DELETE FROM citations WHERE "entityId" = $1`, [fixture.showId]);
    const post = "https://blog.example.test/2011/05/a-post.html";
    const blog = await source("A Post About The Night", true, "blog post", { zoteroData: { blogTitle: "Test Live Blog" } });
    const author = await entity("PERSON");
    await row("people", ["id", "name", "key", "slug"], [author, "Corey Writer", `corey-writer-${author}`, `corey-writer-${author}`]);
    await row("source_creators", ["sourceId", "position", "name", "creatorType", "personId"], [blog, 0, "Corey Writer", "author", author], false);
    await cite(fixture.showId, blog, null, { place: post });
    const show = (await getPublicShow(fixture.slug, db))!;
    expect(boxText(show)).toEqual(["Test Live Blog (Corey Writer)"]);
    const parts = show.sourcesBox[0].credits[0].parts;
    expect(parts[0]).toEqual({ text: "Test Live Blog", href: post });
    // The author only wrote the post: a name with no page (HSA-633).
    expect(parts.find((part) => part.text === "Corey Writer")?.href).toBeNull();
  });

  it("reads the name of a public person only, and never a private one's", async () => {
    await query(`DELETE FROM citations WHERE "entityId" = $1`, [fixture.showId]);
    const list = await source("Test List", true, "tape list");
    await cite(fixture.showId, list, "SHOW_DATE");
    for (const [name, isPublic] of [["Jane Teller", true], ["SECRET-TELLER-q7", false]] as const) {
      const person = await entity("PERSON", isPublic);
      await row("people", ["id", "name", "key", "slug"], [person, name, `teller-${person}`, `teller-${person}`]);
      await query(`INSERT INTO citations ("entityId", "contributorId", aspect, "updatedAt") VALUES ($1, $2, 'SHOW_DATE'::"CitationAspect", now())`, [fixture.showId, person]);
    }
    counter.reset();
    const rows = await loadShowCredits(counter.client, fixture.showId);
    expect(rows.map((one) => one.contributorName)).toEqual([null, "Jane Teller", null]);
    // The citation query joins no person: the names come from the public people alone.
    expect(counter.queries().filter((sql) => sql.includes('"citations"')).join("\n")).not.toContain('"people"');
    expect(boxText((await getPublicShow(fixture.slug, db))!)[0]).toBe("Date: Test List · From Jane Teller");
  });

  it("names the public person of a private source's citation, and gives nothing of the source", async () => {
    await query(`DELETE FROM citations WHERE "entityId" = $1`, [fixture.showId]);
    const base = await source("Test Base", true, "website");
    const list = await source("SECRET-LIST-TITLE-q9", false, "SECRET-LIST-KIND-q9", { sourceUrl: "https://example.test/SECRET-LIST-URL-q9" });
    for (const [name, isPublic, aspect] of [["Jane Teller", true, "SHOW_SETLIST"], ["SECRET-TELLER-q9", false, "SHOW_DATE"]] as const) {
      const person = await entity("PERSON", isPublic);
      await row("people", ["id", "name", "key", "slug"], [person, name, `teller-${person}`, `teller-${person}`]);
      await query(
        `INSERT INTO citations ("entityId", "sourceId", "contributorId", "viaSourceId", aspect, place, note, "updatedAt") VALUES ($1, $2, $3, $4, $5::"CitationAspect", 'SECRET-PLACE-q9', 'SECRET-NOTE-q9', now())`,
        [fixture.showId, list, person, base, aspect],
      );
    }
    const rows = await loadShowCredits(counter.client, fixture.showId);
    expect(rows.map((one) => [one.contributorName, one.sourceKind, one.place, one.via])).toEqual([["Jane Teller", null, null, null], [null, null, null, null]]);
    const show = (await getPublicShow(fixture.slug, db))!;
    // The fixture has a circulating recording too.
    expect(boxText(show)).toEqual([expect.stringMatching(/^Setlist: .+ recording · From Jane Teller$/)]);
    expect(JSON.stringify([rows, show.sourcesBox])).not.toContain("SECRET");
  });

  it("gives of a private tape source of the setlist only that there is a recording", async () => {
    await query(`DELETE FROM citations WHERE "entityId" = $1`, [fixture.showId]);
    await cite(fixture.showId, await source("SECRET-TAPE-TITLE-q6", false, "tape list"), "SHOW_SETLIST", { place: "SECRET-TAPE-PLACE-q6" });
    const rows = await loadShowCredits(db, fixture.showId);
    expect(rows.map((one) => [one.tape, one.sourceKind, one.place])).toEqual([[true, null, null]]);
    // The recording's own mark says whether the tape circulates. A link to hear it does not count.
    const ids = (await getPublicShow(fixture.slug, db))!.recordings.map((one) => one.id);
    expect(ids).not.toEqual([]);
    await query(`UPDATE external_ids SET "isActive" = false WHERE "entityId" = ANY($1)`, [ids]);
    await query(`UPDATE recordings SET "inCirculation" = true WHERE id = ANY($1)`, [ids]);
    expect(boxText((await getPublicShow(fixture.slug, db))!)).toEqual(["Setlist: Circulating recording"]);
    // A cited recording follows its mark too.
    await query(`INSERT INTO citations ("entityId", "recordingId", aspect, "updatedAt") VALUES ($1, $2, 'SHOW_DATE'::"CitationAspect", now())`, [fixture.showId, ids[0]]);
    expect(boxText((await getPublicShow(fixture.slug, db))!)).toEqual(["Date: Circulating recording", "Setlist: Circulating recording"]);
    await query(`DELETE FROM citations WHERE "entityId" = $1 AND "recordingId" = $2`, [fixture.showId, ids[0]]);
    await query(`UPDATE recordings SET "inCirculation" = false WHERE id = ANY($1)`, [ids]);
    const show = (await getPublicShow(fixture.slug, db))!;
    expect(boxText(show)).toEqual(["Setlist: Uncirculated recording"]);
    expect(JSON.stringify([rows, show])).not.toContain("SECRET");
  });

  it("names a public via source after the source, and the source that led to it covers only what it is cited for (item 201)", async () => {
    await query(`DELETE FROM citations WHERE "entityId" = $1`, [fixture.showId]);
    const base = await source("Test Base", true, "website", { sourceUrl: "https://testbase.example/" });
    const book = await source("Test Life Story", true, "book");
    await cite(fixture.showId, book, "SHOW_DATE", { via: base, place: "p. 12" });
    await cite(fixture.showId, book, "SHOW_PLACE", { via: base, place: "p. 12" });
    await cite(fixture.showId, base, "SHOW_SETLIST");
    const show = (await getPublicShow(fixture.slug, db))!;
    expect(boxText(show)).toEqual(["Date/Venue: Test Life Story, via Test Base", "Setlist: Test Base"]);
    expect(show.sourcesBox[0].credits[0].parts.find((part) => part.text === "Test Base")?.href).toBe("https://testbase.example/");
  });

  it("never reads the title, address or name of a private via source, of a public source or of a GDSets image", async () => {
    await query(`DELETE FROM citations WHERE "entityId" = $1`, [fixture.showId]);
    const secret = { title: "SECRET-VIA-TITLE-q8", url: "https://example.test/SECRET-VIA-URL-q8", zotero: "SECRET-VIA-ZOTERO-q8", author: "SECRET-VIA-AUTHOR-q8" };
    const hidden = await source(secret.title, false, "blog post", { sourceUrl: secret.url, zoteroData: { blogTitle: secret.zotero } });
    await row("source_creators", ["sourceId", "position", "name", "creatorType"], [hidden, 0, secret.author, "author"], false);
    const book = await source("Test Life Story", true, "book");
    await cite(fixture.showId, book, null, { via: hidden });
    const page = "https://www.gdsets.com/1982-06-11-test.htm";
    const image = await source("SECRET-IMAGE-TITLE-q8", false, "poster");
    await cite(fixture.showId, image, "SHOW_SETLIST", { place: page, via: hidden });

    counter.reset();
    const rows = await loadShowCredits(counter.client, fixture.showId);
    expect(rows.map((one) => one.via)).toEqual([null, null]);
    // The via sources are read by ID, public ones only: a private one comes back as no row.
    const viaReads = counter.queries().filter((sql) => /FROM "public"\."sources"/.test(sql) && !sql.includes('"citations"'));
    expect(viaReads).toHaveLength(1);
    expect(viaReads[0]).toContain('"isPublic"');
    expect(counter.queries().filter((sql) => sql.includes('"citations"'))).toHaveLength(1);
    const show = (await getPublicShow(fixture.slug, db))!;
    expect(boxText(show)).toEqual(["Date/Venue: Test Life Story", "Setlist: Test Life Story · Poster on GDSets"]);
    for (const value of Object.values(secret)) {
      expect(JSON.stringify(rows), value).not.toContain(value);
      expect(JSON.stringify(show), value).not.toContain(value);
    }
  });

  it("reads only the show record's own citations, in one query, and not Written about or Mentioned in", async () => {
    // A public source cited on a segment: the box must not name it, and the read must not touch it.
    const segment = (await getPublicShow(fixture.slug, db))!.sets[0].segments[0].id;
    const songSource = await source("Test Song Source", true, "tape list");
    await cite(segment, songSource, "SEGMENT_IDENTIFICATION");
    // A via source (item 201) needs one small read of its own, by ID, and only when a citation names one.
    await cite(fixture.showId, await source("Test Via Book", true, "book"), "SHOW_DATE", { via: await source("Test Via Base", true, "website") });

    counter.reset();
    const show = (await getPublicShow(fixture.slug, counter.client))!;
    const queries = counter.queries();
    const citationReads = queries.filter((sql) => sql.includes('"citations"'));
    expect(citationReads, citationReads.join("\n\n")).toHaveLength(1);
    // "Written about" is a read of the references table itself (the person-page rule only tests one inside its own `where`).
    const about = queries.filter((sql) => /^\s*SELECT [^]*? FROM "public"\."references" AS "t0"/.test(sql));
    expect(about, about.join("\n\n").slice(0, 3000)).toHaveLength(0);
    expect(JSON.stringify(show.sourcesBox)).not.toContain("Test Song Source");
    expect(show.sourcesBox.length).toBeGreaterThan(0);

    // The Verbose and Sources views read the wider citations, Written about and Mentioned in themselves.
    counter.reset();
    const evidence = await getPublicShowEvidence(show, counter.client);
    expect(counter.count()).toBe(3);
    expect(evidence.citations.map((one) => one.sourceTitle)).toContain("Test Song Source");
  });
});
