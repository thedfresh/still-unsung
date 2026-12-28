import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getGuideFacts } from "@/lib/data/public/guide-blocks";
import { listenChoice } from "@/lib/data/recording-search";
import { getPrisma } from "@/lib/db";
import { parseGuide } from "@/lib/guide-pages/blocks";
import { ARCHIVE_LINK_SYSTEM } from "@/lib/recordings/archive-links";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity } from "../support/show-builder";

// HSA-57: what the blocks of a guide name is read from public records only. Invented data only.

const db = getPrisma();

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  // The import makes this list value on the real site; the seed does not hold it.
  await db.linkSystem.upsert({ where: { name: ARCHIVE_LINK_SYSTEM }, update: {}, create: { name: ARCHIVE_LINK_SYSTEM, purpose: "LISTEN", urlTemplate: "https://archive.org/details/{value}" } });
});
afterAll(async () => {
  await db.$disconnect();
});

async function outsideId(entityId: number, system: string, value: string): Promise<void> {
  const linkSystemId = (await db.linkSystem.findUniqueOrThrow({ where: { name: system } })).id;
  await db.externalId.create({ data: { entityId, linkSystemId, value } });
}

async function recording(showId: number, item: string, isPublic = true): Promise<number> {
  const id = await entity("RECORDING", isPublic);
  await db.recording.create({ data: { id, showId } });
  await outsideId(id, ARCHIVE_LINK_SYSTEM, item);
  return id;
}

async function album(title: string, isPublic = true): Promise<number> {
  const id = await entity("SOURCE", isPublic);
  const sourceKindId = (await db.sourceKind.findUniqueOrThrow({ where: { name: "album" } })).id;
  await db.source.create({ data: { id, key: title.toLowerCase().replaceAll(" ", "-"), title, sourceKindId, dateYear: 1985 } });
  return id;
}

const guideOf = (...listen: string[]) => parseGuide(`## One\nText.\n\n${listen.map((line) => `\`\`\`listen\n${line}\nWhy.\n\`\`\``).join("\n\n")}`);

async function namesOf(...listen: string[]) {
  const guide = guideOf(...listen);
  const { recordings } = await getGuideFacts(guide, db);
  return guide.chapters.flatMap((chapter) => chapter.units.flatMap((unit) => unit.listen)).map((block) => recordings.get(block)?.show.slug ?? null);
}

describe("the recordings of a guide (HSA-57)", () => {
  it("tells the early and the late show of one archive item apart, and reads a month", async () => {
    const early = await addShow({ slug: "early", year: 1961, month: 5, day: 2, timeLabel: "Early" });
    const late = await addShow({ slug: "late", year: 1961, month: 5, day: 2, timeLabel: "Late" });
    const month = await addShow({ slug: "month", year: 1962, month: 4 });
    for (const show of [early, late]) await recording(show, "invented.both");
    await recording(month, "invented.month");
    expect(await namesOf("[[1961-05-02 late]] invented.both", "[[1961-05-02 early]] invented.both", "[[1962-04|Sessions]] invented.month")).toEqual(["late", "early", "month"]);
    expect(await namesOf("[[1961-05-03]] invented.both", "[[1961-05-02]] invented.other")).toEqual([null, null]);
  });

  it("never names a private show or a private recording", async () => {
    await recording(await addShow({ slug: "private-show", year: 1961, month: 5, day: 2, isPublic: false }), "invented.a");
    await recording(await addShow({ slug: "public-show", year: 1961, month: 5, day: 3 }), "invented.b", false);
    expect(await namesOf("[[1961-05-02]] invented.a", "[[1961-05-03]] invented.b")).toEqual([null, null]);
  });
});

describe("the albums of a guide (HSA-57)", () => {
  it("prefers the services, falls back to an unofficial stream, and leaves out a private album", async () => {
    const both = await album("Invented '85");
    await db.linkSystem.update({ where: { name: "Spotify" }, data: { urlTemplate: "https://open.spotify.com/album/{value}" } });
    await outsideId(both, "Spotify", "abc");
    await outsideId(both, "YouTube", "vid1");
    await outsideId(await album("Only Upload"), "YouTube", "vid2");
    await album("Nowhere");
    await album("Secret Album", false);
    const titles = ["Invented ’85", "only upload", "Nowhere", "Secret Album"];
    const guide = parseGuide(`## One\nText.\n\`\`\`deeper\n${titles.map((title) => `Album: [[album:${title}]]`).join("\n")}\n\`\`\``);
    const { albums } = await getGuideFacts(guide, db);
    expect(albums.get("invented '85")).toMatchObject({ links: [{ service: "Spotify", url: "https://open.spotify.com/album/abc" }], unofficial: null });
    expect(albums.get("only upload")).toMatchObject({ links: [], unofficial: "https://www.youtube.com/watch?v=vid2" });
    expect(albums.get("nowhere")).toMatchObject({ links: [], unofficial: null });
    expect(albums.has("secret album")).toBe(false);
  });
});

it("a picked recording gives the block's first line, or nothing when it cannot be played", async () => {
  const show = await addShow({ slug: "late", year: 1961, month: 5, day: 2, timeLabel: "Late" });
  const played = await recording(show, "invented.item");
  const other = await entity("RECORDING");
  await db.recording.create({ data: { id: other, showId: show } });
  expect(await listenChoice(played, db)).toEqual({ show: "1961-05-02 late", item: "invented.item" });
  expect(await listenChoice(other, db)).toBeNull();
});
