import { afterAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { searchRecordings } from "@/lib/data/recording-search";
import { addShow, entity } from "../support/show-builder";

// HSA-454: a cite form off the show editor finds a recording by the date of its show. Invented data only.

const db = getPrisma();
afterAll(async () => {
  await db.$disconnect();
});

// A year in this range that no show uses. A search by year finds every show of that year, so a
// year that another test or an earlier run used would add its recordings to the answer (HSA-546).
async function freeYear(from: number, span: number): Promise<number> {
  for (;;) {
    const year = from + Math.floor(Math.random() * span);
    if ((await db.show.count({ where: { dateYear: year } })) === 0) return year;
  }
}

async function recordingOf(showId: number, typeName: string | null): Promise<number> {
  const type = typeName === null ? null : await db.recordingType.upsert({ where: { name: typeName }, create: { name: typeName }, update: {} });
  return (await db.recording.create({ data: { id: await entity("RECORDING"), showId, recordingTypeId: type?.id ?? null } })).id;
}

describe("the recordings found by the date of their show", () => {
  it("finds them by a day, a month or a year, in the show order, each worded by its show's date", async () => {
    const year = await freeYear(1500, 100);
    const late = await addShow({ slug: `late-${year}`, year, month: 6, day: 2 });
    const early = await addShow({ slug: `early-${year}`, year, month: 5, day: 23 });
    const other = await addShow({ slug: `other-${year}`, year: year + 100, month: 5, day: 23 });
    const [tapeLate, tapeEarly] = [await recordingOf(late, "SBD"), await recordingOf(early, "AUD")];
    await recordingOf(other, "SBD");

    const day = await searchRecordings(`${year}-05-23`);
    expect(day).toEqual([{ id: tapeEarly, label: `AUD recording #${tapeEarly} of ${year}-05-23` }]);
    expect((await searchRecordings(`${year}-05`)).map((r) => r.id)).toEqual([tapeEarly]);
    expect((await searchRecordings(String(year))).map((r) => r.id)).toEqual([tapeEarly, tapeLate]);
  });

  it("finds shows of a partial date, a range and no year, and marks an uncertain date", async () => {
    // A range apart from the first test's years: its shows would match this test's day search.
    const year = await freeYear(1600, 100);
    const yearOnly = await addShow({ slug: `yearonly-${year}`, year });
    const run = await addShow({ slug: `run-${year}`, year, month: 5, day: 22 });
    const wrongDay = await addShow({ slug: `wrong-${year}`, year, month: 5, day: 30 });
    await db.show.update({ where: { id: run }, data: { dateEndYear: year, dateEndMonth: 5, dateEndDay: 24, dateCertainty: "PROBABLE" } });
    const noYear = await addShow({ slug: `noyear-${year}`, year });
    await db.show.update({ where: { id: noYear }, data: { dateYear: null } });
    const [tapeYearOnly, tapeRun] = [await recordingOf(yearOnly, "SBD"), await recordingOf(run, "SBD")];
    await recordingOf(wrongDay, "SBD");
    const tapeNoYear = await recordingOf(noYear, "SBD");

    const day = await searchRecordings(`${year}-05-23`);
    expect(day.map((r) => r.id).sort()).toEqual([tapeYearOnly, tapeRun].sort());
    expect(day.find((r) => r.id === tapeRun)?.label).toBe(`SBD recording #${tapeRun} of ${year}-05-22 to ${year}-05-24 (probable)`);
    expect((await searchRecordings("undated")).map((r) => r.id)).toContain(tapeNoYear);
    expect((await searchRecordings(String(year))).map((r) => r.id)).not.toContain(tapeNoYear);
    // The undated search has a limit: remove this undated recording so it does not crowd out a later one.
    await db.recording.delete({ where: { id: tapeNoYear } });
  });

  it("lists the shows of the searched day before the shows of only its year, so the limit does not hide them", async () => {
    const year = await freeYear(1700, 100);
    const yearOnly = await addShow({ slug: `crowd-${year}`, year });
    for (let i = 0; i < 15; i++) await recordingOf(yearOnly, "AUD");
    const onTheDay = await recordingOf(await addShow({ slug: `day-${year}`, year, month: 5, day: 23 }), "SBD");

    const ids = (await searchRecordings(`${year}-05-23`)).map((r) => r.id);
    expect(ids).toHaveLength(15);
    expect(ids[0]).toBe(onTheDay);
  });

  it("finds nothing for text that is not a date", async () => {
    expect(await searchRecordings("Winterland")).toEqual([]);
    expect(await searchRecordings("")).toEqual([]);
  });
});
