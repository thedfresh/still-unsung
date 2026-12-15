import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { sourceCitationCounts } from "@/lib/data/sources/cited";
import { getSourceEditData } from "@/lib/data/sources/edit";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, entity, songWorkKind, testSetType } from "../support/show-builder";

// HSA-537: a source's list card lists the facts it supports, one row per citation, in groups by the
// kind of record it is on; each row links to that record's admin page. Invented data.

const db = getPrisma();
let sourceId: number;
let ids: { show: number; segment: number; work: number };

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const kind = (await db.sourceKind.upsert({ where: { name: "Notebook" }, create: { name: "Notebook" }, update: {} })).id;
  sourceId = (await db.source.create({ data: { id: await entity("SOURCE"), key: "invented-notebook", title: "Invented Notebook", sourceKindId: kind } })).id;
  const work = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Song", workKindId: await songWorkKind() } })).id;
  const show = await addShow({ slug: "sc-show", year: 1978, month: 3, day: 17 });
  const { segmentIds } = await addSetlist(show, await testSetType("sc"), [{ workId: work }]);
  ids = { show, segment: segmentIds[0], work };
  // The work first, then the show twice: the groups follow the kinds' order, not the order of citing.
  for (const [entityId, aspect] of [[work, "WORK_CREDIT"], [show, "SHOW_DATE"], [show, null], [segmentIds[0], null]] as const) {
    await db.citation.create({ data: { entityId, sourceId, aspect } });
  }
});
afterAll(async () => {
  await db.$disconnect();
});

describe("a source's list card", () => {
  it("lists the facts it supports by record kind, each row a link to its record", async () => {
    const card = (await getSourceEditData(sourceId))!.card;
    expect(card.kind).toBe("Source · Notebook");
    expect(card.groups.map((group) => [group.title, group.count])).toEqual([
      ["Shows", 2],
      ["Segments", 1],
      ["Songs", 1],
    ]);
    const [shows, segments, songs] = card.groups;
    expect(shows.rows.map((row) => [row.detail, row.href])).toEqual([
      ["the date", `/admin/shows/${ids.show}`],
      ["the whole record", `/admin/shows/${ids.show}`],
    ]);
    expect(segments.rows[0].href).toContain(`/admin/shows/${ids.show}`);
    expect(songs.rows.map((row) => [row.label, row.detail, row.href])).toEqual([[expect.stringContaining("Invented Song"), "the credit", `/admin/works/${ids.work}`]]);
  });

  it("counts the facts as the sources list does, and says when the source has no text", async () => {
    const counts = await sourceCitationCounts(db, [sourceId]);
    expect(counts.get(sourceId)).toBe(4);
    expect((await getSourceEditData(sourceId))!.card.line).toBe("Cited for 4 facts · no text yet");
    await db.source.update({ where: { id: sourceId }, data: { extractedText: "Some text." } });
    expect((await getSourceEditData(sourceId))!.card.line).toBe("Cited for 4 facts");
  });
});
