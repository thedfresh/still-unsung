import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { songPerformances } from "@/lib/data/counting";
import { performersOf, sangAt } from "@/lib/data/membership";
import { getPublicShow } from "@/lib/data/public/show";
import { songNotes } from "@/lib/shows/setlist";
import { getPrisma } from "@/lib/db";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// The membership module (HSA-301): who sang by the one rule (vocal entries, then the work's default
// singer in the lineup, then Hunter), Hunter in the lineup of his own bands, and one read of a
// record per request. Invented data only.

// A per-request memo, as React gives a server render. Outside a render `cache` does not memoize, so
// the test stands in for it: one result for the same arguments.
vi.mock("react", async (original) => {
  const actual = await original<typeof import("react")>();
  const cache = <A extends unknown[], R>(fn: (...args: A) => R) => {
    const seen = new Map<string, R>();
    const objects = new Map<object, number>();
    return (...args: A): R => {
      const idOf = (arg: object): number => {
        if (!objects.has(arg)) objects.set(arg, objects.size);
        return objects.get(arg) as number;
      };
      const key = args.map((arg) => (typeof arg === "object" && arg !== null ? `object${idOf(arg)}` : String(arg))).join("|");
      if (!seen.has(key)) seen.set(key, fn(...args));
      return seen.get(key) as R;
    };
  };
  return { ...actual, cache };
});

const db = getPrisma();
const tag = randomBytes(4).toString("hex");

const ids = { hunter: 0, melton: 0, gus: 0, bandH: 0, bandOther: 0, songD: 0, songE: 0, early: 0, late: 0, sungByDefault: 0, sungByHunter: 0, sungByVocal: 0, played: 0, lateD: 0 };

async function person(name: string, key: string): Promise<number> {
  const id = await entity("PERSON");
  await row("people", ["id", "name", "key", "slug"], [id, name, key, `${key}-${tag}`]);
  return id;
}

async function work(title: string): Promise<number> {
  const id = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [id, `${title} ${tag}`, `${title.toLowerCase()}-${tag}`, await songWorkKind()]);
  return id;
}

async function band(name: string, isHunterBand: boolean): Promise<number> {
  const id = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [id, `${name} ${tag}`, `${name.toLowerCase()}-${tag}`, isHunterBand]);
  return id;
}

async function member(personId: number, bandId: number, from: number, to: number | null) {
  await row("lineup_entries", ["id", "personId", "bandId", "dateYear", "dateEndYear"], [await entity("LINEUP_ENTRY"), personId, bandId, from, to]);
}

beforeAll(async () => {
  await resetDatabase(db);
  const main = await listValue("set_types", "name", `set ${tag}`, { displayName: "" });
  ids.hunter = await person("Robert Hunter", HUNTER_KEY);
  ids.melton = await person("Mel Singer", `melton-${tag}`);
  ids.gus = await person("Gus Guest", `gus-${tag}`);
  ids.bandH = await band("Hunter Band", true);
  ids.bandOther = await band("Other Band", false);
  ids.songD = await work("Song D");
  ids.songE = await work("Song E");
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), ids.songD, ids.melton]);

  // Hunter's member dates (1975 to 1976) miss both shows. Melton is a member from 1985 to 1986.
  await member(ids.hunter, ids.bandH, 1975, 1976);
  await member(ids.melton, ids.bandH, 1985, 1986);

  // 1985: Melton is in the lineup. 1990: his dates have ended.
  ids.early = await addShow({ slug: `1985-01-01-${tag}`, year: 1985, month: 1, day: 1, bandId: ids.bandH });
  const early = await addSet(ids.early, main);
  ids.sungByDefault = await addSegment(early, "a", { workId: ids.songD });
  ids.sungByHunter = await addSegment(early, "b", { workId: ids.songE });
  ids.sungByVocal = await addSegment(early, "c", { workId: ids.songD });
  ids.played = await addSegment(early, "d", { workId: ids.songD, delivery: "PLAYED" });
  await query(`INSERT INTO vocal_entries (id, "segmentId", "personId", role, "updatedAt") VALUES ($1, $2, $3, 'LEAD', now())`, [await entity("VOCAL_ENTRY"), ids.sungByVocal, ids.gus]);
  ids.late = await addShow({ slug: `1990-01-01-${tag}`, year: 1990, month: 1, day: 1, bandId: ids.bandH });
  ids.lateD = await addSegment(await addSet(ids.late, main), "a", { workId: ids.songD });
});

describe("review fixes", () => {

  it("takes the lineup from the set's own band, not the show's", async () => {
    const cal = await person("Cal Comfort", `cal-${tag}`);
    const bandC = await band("Comfort Band", false);
    const song = await work("Song G");
    await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), song, cal]);
    await member(cal, bandC, 1978, 1979);
    // A show of Hunter's band with one set by the other band.
    const show = await addShow({ slug: `1978-03-10-${tag}`, year: 1978, month: 3, day: 10, bandId: ids.bandH });
    const set = await addSet(show, await listValue("set_types", "name", `set ${tag}`, { displayName: "" }));
    await query(`UPDATE sets SET "bandId" = $1 WHERE id = $2`, [bandC, set]);
    await addSegment(set, "a", { workId: song });
    const page = await getPublicShow(`1978-03-10-${tag}`, db);
    expect(page!.sets[0].segments[0].derivedSingers).toEqual([{ name: "Cal Comfort", personSlug: `cal-${tag}-${tag}` }]);
    expect(page!.sets[0].lineup.map((line) => line.name)).toEqual(["Cal Comfort"]);
    expect((await sangAt(db, { id: cal, key: `cal-${tag}` })).map((s) => s.title)).toEqual([`Song G ${tag}`]);
    expect((await sangAt(db, { id: ids.hunter, key: HUNTER_KEY })).map((s) => s.title)).not.toContain(`Song G ${tag}`);
  });
});

describe("a lead of one part (HSA-365)", () => {
  async function vocal(segmentId: number, personId: number | null, scope: { passageId?: number; scopeNote?: string }) {
    await query(`INSERT INTO vocal_entries (id, "segmentId", "personId", role, "passageId", "scopeNote", "updatedAt") VALUES ($1, $2, $3, 'LEAD', $4, $5, now())`, [
      await entity("VOCAL_ENTRY"),
      segmentId,
      personId,
      scope.passageId ?? null,
      scope.scopeNote ?? null,
    ]);
  }

  it("keeps the default singer on the show page and in the counts", async () => {
    const dana = await person("Dana Part", `dana-${tag}`);
    const song = await work("Song P");
    await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), song, ids.melton]);
    const bridge = await entity("PASSAGE");
    await row("passages", ["id", "workId", "label"], [bridge, song, "bridge"]);
    const slug = `1985-07-04-${tag}`;
    const show = await addShow({ slug, year: 1985, month: 7, day: 4, bandId: ids.bandH });
    const set = await addSet(show, await listValue("set_types", "name", `set ${tag}`, { displayName: "" }));
    // A known singer leads the bridge; an unknown singer leads the last chorus of the next play.
    await vocal(await addSegment(set, "a", { workId: song }), dana, { passageId: bridge });
    await vocal(await addSegment(set, "b", { workId: song }), null, { scopeNote: "last chorus" });

    const page = await getPublicShow(slug, db);
    const melton = { name: "Mel Singer", personSlug: `melton-${tag}-${tag}` };
    expect(page!.sets[0].segments.map((segment) => segment.derivedSingers)).toEqual([[melton], [melton]]);

    // Melton is counted as the singer of both plays; Dana sang a part beside him.
    expect((await sangAt(db, { id: ids.melton, key: `melton-${tag}` })).find((s) => s.workId === song)).toMatchObject({ shows: 1, roles: ["lead"] });
    // Dana's own list marks the entry as a part, not a lead of the whole song.
    expect((await sangAt(db, { id: dana, key: `dana-${tag}` })).find((s) => s.workId === song)).toMatchObject({ shows: 1, roles: ["lead on the bridge"] });
    // The setlist row lists the known part-only lead as an extra; the unknown one adds nothing.
    const [known, unknown] = page!.sets[0].segments;
    expect(songNotes(known)).toEqual(["Sung by Mel Singer.", "lead on the bridge: Dana Part."]);
    expect(songNotes(unknown)).toEqual(["Sung by Mel Singer."]);
    const plays = (await songPerformances(db)).filter((one) => one.workId === song);
    const performers = await performersOf(db, plays);
    expect(plays.map((one) => [...(performers.get(one)?.singers ?? [])].sort())).toEqual(expect.arrayContaining([[ids.melton, dana].sort(), [ids.melton]]));
  });
});

describe("a read that fails", () => {
  it.each(["the lineup", "the sets"])("%s: the call fails, and no other promise is left unhandled", async (which) => {
    const plays = await songPerformances(db);
    expect(plays.length).toBeGreaterThan(0);
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    const fail = (ms: number) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error("connection lost")), ms));
    // The lineup is the one raw query; the sets' places are the first read of `set`.
    const failing = new Proxy(db, {
      get: (target, name) => {
        if (name === "$queryRaw") return () => fail(which === "the lineup" ? 0 : 60);
        if (name === "set") return { findMany: () => fail(which === "the lineup" ? 60 : 0) };
        return Reflect.get(target, name);
      },
    });
    await expect(performersOf(failing, plays)).rejects.toThrow("connection lost");
    await new Promise((resolve) => setTimeout(resolve, 120));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe("several lead singers (HSA-459)", () => {
  async function lead(segmentId: number, personId: number, scope: { passageId?: number } = {}) {
    await query(`INSERT INTO vocal_entries (id, "segmentId", "personId", role, "passageId", "updatedAt") VALUES ($1, $2, $3, 'LEAD', $4, now())`, [await entity("VOCAL_ENTRY"), segmentId, personId, scope.passageId ?? null]);
  }

  it("shows two whole-row leads, two default leads in the lineup, and one default lead out of the lineup", async () => {
    const [ann, ben, cy] = [await person("Ann Alpha", `ann-${tag}`), await person("Ben Beta", `ben-${tag}`), await person("Cy Gamma", `cy-${tag}`)];
    const main = await listValue("set_types", "name", `set ${tag}`, { displayName: "" });
    const song = await work("Song Q");
    for (const singer of [ann, ben]) await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), song, singer]);
    await member(ann, ids.bandH, 1987, 1989);
    await member(ben, ids.bandH, 1987, 1987);
    const both = await addShow({ slug: `1987-05-05-${tag}`, year: 1987, month: 5, day: 5, bandId: ids.bandH });
    const bothSet = await addSet(both, main);
    await addSegment(bothSet, "a", { workId: song });
    // Two leads of the whole row on one performance (the segment level beats the default).
    const own = await addSegment(bothSet, "b", { workId: song });
    await lead(own, cy);
    await lead(own, ann);
    // A lead for each of two singers on a passage of their own: extras, beside the default leads.
    const bridge = await entity("PASSAGE");
    const verse = await entity("PASSAGE");
    await row("passages", ["id", "workId", "label"], [bridge, song, "bridge"]);
    await row("passages", ["id", "workId", "label"], [verse, song, "verse"]);
    const parts = await addSegment(bothSet, "c", { workId: song });
    await lead(parts, ann, { passageId: verse });
    await lead(parts, cy, { passageId: bridge });
    // 1988: Ben's membership has ended, so only Ann is in the lineup.
    const alone = await addShow({ slug: `1988-05-05-${tag}`, year: 1988, month: 5, day: 5, bandId: ids.bandH });
    await addSegment(await addSet(alone, main), "a", { workId: song });

    const first = await getPublicShow(`1987-05-05-${tag}`, db);
    const [defaults, wholeRow, partOnly] = first!.sets[0].segments;
    expect(songNotes(defaults)[0]).toBe("Lead vocals: Ann Alpha, Ben Beta.");
    expect(songNotes(wholeRow)[0]).toBe("Lead vocals: Cy Gamma, Ann Alpha.");
    expect(songNotes(partOnly)).toEqual(expect.arrayContaining(["Lead vocals: Ann Alpha, Ben Beta.", "lead on the verse: Ann Alpha.", "lead on the bridge: Cy Gamma."]));

    const second = await getPublicShow(`1988-05-05-${tag}`, db);
    expect(songNotes(second!.sets[0].segments[0])[0]).toBe("Sung by Ann Alpha.");
  });

  it("names Hunter beside another default lead, and not alone (HSA-459)", async () => {
    const dee = await person("Dee Delta", `dee-${tag}`);
    const main = await listValue("set_types", "name", `set h ${tag}`, { displayName: "" });
    const duet = await work("Song R");
    const solo = await work("Song S");
    for (const singer of [ids.hunter, dee]) await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), duet, singer]);
    await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), solo, ids.hunter]);
    await member(ids.hunter, ids.bandH, 1990, 1990);
    await member(dee, ids.bandH, 1990, 1990);
    const show = await addShow({ slug: `1990-06-06-${tag}`, year: 1990, month: 6, day: 6, bandId: ids.bandH });
    const setId = await addSet(show, main);
    await addSegment(setId, "a", { workId: duet });
    await addSegment(setId, "b", { workId: solo });
    const [both, hunterOnly] = (await getPublicShow(`1990-06-06-${tag}`, db))!.sets[0].segments;
    expect(songNotes(both)[0]).toBe("Lead vocals: Robert Hunter, Dee Delta.");
    expect(songNotes(hunterOnly).some((note) => note.includes("Robert Hunter"))).toBe(false);
  });
});
