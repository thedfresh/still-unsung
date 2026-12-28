import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { MIN_RUN_GAP_MS } from "@/lib/link-check/outcome";
import type { Outside } from "@/lib/link-check/ask";
import { collectLinks } from "@/lib/data/link-check/collect";
import { buildLinkReport } from "@/lib/data/link-check/report";
import { runLinkCheck } from "@/lib/data/link-check/run";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addNote, addSegment, addSet, addShow, entity, listValue, row, testSetType } from "../support/show-builder";

// The link-rot check (HSA-657), on invented data: which outside links the public site shows, how
// a run stores what it finds, which links the admin list names, and that no link changes.

const db = getPrisma();
const tag = randomBytes(4).toString("hex");
const url = (name: string) => `https://${tag}.example.test/${name}`;

let publicPerson = 0;
let guide = 0;

async function person(name: string, isPublic: boolean): Promise<number> {
  const id = await entity("PERSON", isPublic);
  await row("people", ["id", "name", "key", "slug"], [id, name, `${name}-${tag}`, `${name}-${tag}`]);
  return id;
}

async function source(name: string, isPublic: boolean, sourceUrl: string | null, licenseUrl: string | null): Promise<void> {
  const id = await entity("SOURCE", isPublic);
  const kind = await listValue("source_kinds", "name", "book");
  await row("sources", ["id", "key", "title", "sourceKindId", "sourceUrl", "licenseUrl"], [id, `key-${name}-${tag}`, name, kind, sourceUrl, licenseUrl]);
}

async function backlink(column: "fromNoteId" | "fromGuidePageId" | "fromEntityId", id: number, address: string): Promise<void> {
  await row("backlinks", [column, "url"], [id, address], false);
}

async function noteWith(address: string, isPublic: boolean, entityId: number): Promise<void> {
  await addNote(`See ${address}`, isPublic, entityId);
  const noteId = (await query<{ id: number }>(`SELECT max(id) AS id FROM notes`))[0].id;
  await backlink("fromNoteId", noteId, address);
}

beforeAll(async () => {
  await resetDatabase(db);
  publicPerson = await person("Linktest Public", true);
  const hidden = await person("Linktest Hidden", false);

  // 1. Verified IDs: a public record's active ID shows; an inactive or a private one does not.
  const system = await row("link_systems", ["name", "purpose", "urlTemplate"], [`Test system ${tag}`, "IDENTIFY", `https://${tag}.example.test/id/{value}`], false);
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, 'one', now())`, [publicPerson, system]);
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "isActive", "updatedAt") VALUES ($1, $2, 'inactive', false, now())`, [publicPerson, system]);
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, 'hidden', now())`, [hidden, system]);

  // 2. A source's own addresses.
  await source("Linktest Open Book", true, url("source"), url("license"));
  await source("Linktest Hidden Book", false, url("hidden-source"), null);

  // 3. Public notes count through a public record; a private note, or one on a private record only, does not.
  await noteWith(url("note"), true, publicPerson);
  await noteWith(url("note-private"), false, publicPerson);
  await noteWith(url("note-hidden-record"), true, hidden);

  // 4. A guide page and the page text of a record.
  guide = await entity("GUIDE_PAGE", true);
  await row("guide_pages", ["id", "title", "body", "slug"], [guide, `Linktest guide ${tag}`, "text", `linktest-${tag}`]);
  await backlink("fromGuidePageId", guide, url("guide"));
  await backlink("fromEntityId", publicPerson, url("page-text"));
  await backlink("fromEntityId", hidden, url("page-text-hidden"));
  // The same address twice, and one with a "#" part: one address to ask.
  await backlink("fromEntityId", publicPerson, `${url("guide")}#top`);
});

/** A stand-in for the outside sites: every address answers as `answers` says, else 200. */
function standIn(answers: Record<string, number>, state: { clock: number }): Outside {
  return {
    now: () => state.clock,
    sleep: async (ms) => {
      state.clock += ms;
    },
    fetch: async (address) => new Response("x", { status: address.endsWith("/robots.txt") ? 404 : (answers[address] ?? 200) }),
  };
}

describe("which outside links the public site shows", () => {
  it("finds every kind of link, once, and none that a public page hides", async () => {
    const found = [...(await collectLinks(db)).keys()].sort();
    expect(found).toEqual(
      [`https://${tag}.example.test/id/one`, url("source"), url("license"), url("note"), url("guide"), url("page-text")].sort(),
    );
  });

  it("names the records that hold a link", async () => {
    const links = await collectLinks(db);
    expect(links.get(url("guide"))).toEqual(expect.arrayContaining([{ entityId: guide, kind: "GUIDE_PAGE" }, { entityId: publicPerson, kind: "PERSON" }]));
    expect(links.get(url("note"))).toEqual([{ entityId: publicPerson, kind: "PERSON" }]);
  });
});

describe("a run of the check", () => {
  it("marks a link broken only after it fails in two runs, and writes no change to a link", async () => {
    const state = { clock: Date.now() };
    const answers = { [url("source")]: 404, [url("note")]: 503 };
    const linksBefore = await query(`SELECT id, value, "isActive", "checkedAt" FROM external_ids ORDER BY id`);
    const backlinksBefore = await query(`SELECT * FROM backlinks ORDER BY id`);

    const first = await runLinkCheck(db, standIn(answers, state));
    expect(first).toMatchObject({ asked: 6, failed: 2 });
    expect((await buildLinkReport(db)).broken).toEqual([]);

    state.clock += MIN_RUN_GAP_MS;
    await runLinkCheck(db, standIn(answers, state));
    const report = await buildLinkReport(db);
    expect(report.broken.map((link) => [link.url, link.outcome])).toEqual([
      [url("source"), "GONE"],
      [url("note"), "TEMPORARY"],
    ]);
    expect(report.broken[0].holders).toEqual([{ label: "Linktest Open Book", href: expect.stringMatching(/^\/admin\/sources\/\d+$/) }]);
    expect(report.broken[1].holders[0].label).toBe("Linktest Public");

    expect(await query(`SELECT id, value, "isActive", "checkedAt" FROM external_ids ORDER BY id`)).toEqual(linksBefore);
    expect(await query(`SELECT * FROM backlinks ORDER BY id`)).toEqual(backlinksBefore);
  });

  it("clears a link that works again, and drops a link that no page shows", async () => {
    const state = { clock: Date.now() + 3 * MIN_RUN_GAP_MS };
    await query(`DELETE FROM backlinks WHERE url = $1`, [url("note")]);
    const counts = await runLinkCheck(db, standIn({ [url("source")]: 200 }, state));
    expect(counts.dropped).toBe(1);
    expect((await buildLinkReport(db)).broken).toEqual([]);
    expect(await db.linkCheck.count({ where: { url: url("note") } })).toBe(0);
  });
});

// Last in the file: these records add links, and the counts above do not expect them.
describe("the links of a show", () => {
  it("finds a citation's page and a private image's GDSets page, and names the show, never the private source", async () => {
    const show = await addShow({ slug: `linktest-show-${tag}`, year: 1931, month: 2, day: 3 });
    const setId = await addSet(show, await testSetType(tag));
    const segment = await addSegment(setId, "a", { workId: null });
    const kind = await listValue("source_kinds", "name", "poster");
    const cite = async (isPublic: boolean, title: string, place: string) => {
      const id = await entity("SOURCE", isPublic);
      await row("sources", ["id", "key", "title", "sourceKindId"], [id, `key-${id}-${tag}`, title, kind]);
      await query(`INSERT INTO citations ("entityId", "sourceId", aspect, place, "updatedAt") VALUES ($1, $2, 'SHOW_DATE'::"CitationAspect", $3, now())`, [show, id, place]);
    };
    const gdsets = `https://www.gdsets.com/1931-02-03-${tag}.htm`;
    await cite(true, "Linktest Cited", url("cited-page"));
    await cite(false, "Linktest Secret Image", gdsets);
    await cite(false, "Linktest Secret Letter", url("secret-page"));
    await noteWith(url("segment-note"), true, segment);

    const links = await collectLinks(db);
    expect(links.get(url("cited-page"))).toEqual([{ entityId: show, kind: "SHOW" }]);
    expect(links.get(gdsets)).toEqual([{ entityId: show, kind: "SHOW" }]);
    expect(links.has(url("secret-page"))).toBe(false);

    const state = { clock: Date.now() + 10 * MIN_RUN_GAP_MS };
    const answers = { [gdsets]: 404, [url("segment-note")]: 404 };
    await runLinkCheck(db, standIn(answers, state));
    state.clock += MIN_RUN_GAP_MS;
    await runLinkCheck(db, standIn(answers, state));
    const { broken } = await buildLinkReport(db);
    expect(broken.map((link) => link.url).sort()).toEqual([gdsets, url("segment-note")].sort());
    for (const link of broken) expect(link.holders.map((holder) => holder.href)).toEqual([`/admin/shows/${show}`]);
    expect(JSON.stringify(broken)).not.toContain("Secret");
  });
});
