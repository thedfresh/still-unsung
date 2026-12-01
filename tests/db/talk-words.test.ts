import { beforeEach, describe, expect, it } from "vitest";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicSegmentDetails, getPublicTalkWords } from "@/lib/data/public/show-details";
import { getPrisma } from "@/lib/db";
import { buildDetailsRows } from "@/lib/shows/details";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { resetDatabase } from "../support/reset-database";
import { seedPublicShow, type PublicShowFixture } from "../support/public-show-seed";

const db = getPrisma();

let fixture: PublicShowFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicShow();
});

interface TalkInput {
  key: string;
  summary: string | null;
  words: string | null;
  wordsPublic: boolean;
}

/** Add a spoken segment to the first set of the fixture show. */
async function addTalk(setId: number, input: TalkInput) {
  const entity = await db.entity.create({ data: { kind: "SEGMENT", isPublic: true } });
  await db.segment.create({
    data: {
      id: entity.id,
      setId,
      sortKey: input.key,
      delivery: "SPOKEN",
      summary: input.summary,
      wordsAsHeard: input.words,
      wordsPublic: input.wordsPublic,
    },
  });
}

describe("the words of a talk in the Show view", () => {
  it("shows public words, with the summary above them, and keeps private words out", async () => {
    const show = await db.show.findFirstOrThrow({ where: { slug: fixture.slug }, select: { id: true } });
    const set = await db.set.findFirstOrThrow({ where: { showId: show.id }, orderBy: { position: "asc" }, select: { id: true } });
    await addTalk(set.id, { key: "t1", summary: "T1 summary", words: "T1 public words", wordsPublic: true });
    await addTalk(set.id, { key: "t2", summary: null, words: "T2 public words", wordsPublic: true });
    await addTalk(set.id, { key: "t3", summary: "T3 summary", words: "T3 PRIVATE-WORDS", wordsPublic: false });
    await addTalk(set.id, { key: "t4", summary: null, words: "T4 PRIVATE-WORDS", wordsPublic: false });
    await addTalk(set.id, { key: "t5", summary: null, words: null, wordsPublic: true });

    const loaded = (await getPublicShow(fixture.slug, db))!;
    const words = await getPublicTalkWords(loaded.sets, db);
    const talk = buildShowSetlist(loaded.sets, words).talk;
    const byText = (text: string) => talk.find((entry) => entry.summary === text || entry.words === text)!;

    expect(byText("T1 summary")).toMatchObject({ summary: "T1 summary", words: "T1 public words" });
    expect(byText("T2 public words")).toMatchObject({ summary: null, words: "T2 public words" });
    expect(byText("T3 summary")).toMatchObject({ summary: "T3 summary", words: null });
    // Private words with no summary, and a talk with neither: nothing to show.
    expect(talk.filter((entry) => entry.summary === null && entry.words === null)).toHaveLength(2);

    const page = JSON.stringify({ words: [...words.values()], talk });
    expect(page).not.toContain("PRIVATE-WORDS");
    // The words of a song, public or not, never reach the Stage talk section.
    for (const secret of fixture.secret) expect(page, secret).not.toContain(secret);
  });

  it("never reads the words of a song, the wording of a version or a private talk", async () => {
    const loaded = (await getPublicShow(fixture.slug, db))!;
    const words = await getPublicTalkWords(loaded.sets, db);
    const details = await getPublicSegmentDetails(loaded.sets, db);
    const text = JSON.stringify([[...words.values()], buildShowSetlist(loaded.sets, words), buildDetailsRows(loaded.sets, details)]);
    for (const secret of fixture.secret) expect(text, secret).not.toContain(secret);
  });
});
