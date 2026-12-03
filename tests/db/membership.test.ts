import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { personAppearances } from "@/lib/data/counting";
import { sangAt } from "@/lib/data/membership";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { getPublicShow } from "@/lib/data/public/show";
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

let queries = 0;
const counting = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL as string }),
  log: [{ emit: "event", level: "query" }],
});
counting.$on("query", () => {
  queries += 1;
});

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
  ids.melton = await person("Barry Melton", `melton-${tag}`);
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

afterAll(async () => {
  await counting.$disconnect();
});

describe("who sang a segment on the show page", () => {
  it("names the default singer when that person is in the lineup, and nobody else", async () => {
    const show = await getPublicShow(`1985-01-01-${tag}`, db);
    const bySegment = new Map(show!.sets.flatMap((set) => set.segments).map((segment) => [segment.id, segment]));
    expect(bySegment.get(ids.sungByDefault)!.derivedSingers).toEqual([{ name: "Barry Melton", personSlug: `melton-${tag}-${tag}` }]);
    // No default singer: Hunter sang, and the page says nothing more.
    expect(bySegment.get(ids.sungByHunter)!.derivedSingers).toEqual([]);
    // A vocal entry wins over the default singer.
    expect(bySegment.get(ids.sungByVocal)!.derivedSingers).toEqual([]);
    expect(bySegment.get(ids.sungByVocal)!.vocals).toHaveLength(1);
    // A song that is played, not sung, has no derived singer.
    expect(bySegment.get(ids.played)!.derivedSingers).toEqual([]);
  });

  it("falls back to Hunter when the default singer is not in the lineup", async () => {
    const show = await getPublicShow(`1990-01-01-${tag}`, db);
    expect(show!.sets[0].segments[0].derivedSingers).toEqual([]);
  });
});

describe("Hunter in the lineup of his own bands", () => {
  it("is a member of every show of his band, outside his member dates", async () => {
    const lineup = (await getPublicShow(`1990-01-01-${tag}`, db))!.lineup;
    expect(lineup.map((line) => [line.name, line.role])).toEqual([["Robert Hunter", "member"]]);
    const early = (await getPublicShow(`1985-01-01-${tag}`, db))!.lineup;
    expect(early.map((line) => line.name).sort()).toEqual(["Barry Melton", "Robert Hunter"]);
  });

  it("counts both shows as appearances of Hunter, and none of Melton's after his dates", async () => {
    expect((await personAppearances(db, ids.hunter)).map((a) => a.showId).sort()).toEqual([ids.early, ids.late].sort());
    expect((await personAppearances(db, ids.melton)).map((a) => a.showId)).toEqual([ids.early]);
  });

  it("is not a member of a band that is not his", async () => {
    await member(ids.hunter, ids.bandOther, 1950, 1951);
    const show = await addShow({ slug: `1992-01-01-${tag}`, year: 1992, month: 1, day: 1, bandId: ids.bandOther });
    expect((await personAppearances(db, ids.hunter)).map((a) => a.showId)).not.toContain(show);
  });
});

describe("the sang list", () => {
  it("lists the default singer's songs where he is in the lineup", async () => {
    const rows = await sangAt(db, { id: ids.melton, key: `melton-${tag}` });
    expect(rows).toEqual([{ workId: ids.songD, title: `Song D ${tag}`, slug: `song d-${tag}`, shows: 1, roles: ["lead"] }]);
  });

  it("lists the songs of a vocal entry for the person named", async () => {
    expect(await sangAt(db, { id: ids.gus, key: `gus-${tag}` })).toEqual([{ workId: ids.songD, title: `Song D ${tag}`, slug: `song d-${tag}`, shows: 1, roles: ["lead"] }]);
  });

  it("gives Hunter every sung play that nobody else sang", async () => {
    const rows = await sangAt(db, { id: ids.hunter, key: HUNTER_KEY });
    const byTitle = new Map(rows.map((r) => [r.title, r.shows]));
    // Song E at the early show; Song D at the late show only (Melton and Gus sang it at the early show; the played one is not sung).
    expect(byTitle.get(`Song E ${tag}`)).toBe(1);
    expect(byTitle.get(`Song D ${tag}`)).toBe(1);
    expect(rows).toHaveLength(2);
  });

  it("shows the same list on the person page", async () => {
    const page = await getPublicPersonPage(`melton-${tag}-${tag}`, 1, db);
    expect(page!.sang.map((s) => s.title)).toEqual([`Song D ${tag}`]);
  });
});

describe("review fixes", () => {
  it("does not count a private default-singer row in the sang list", async () => {
    const priv = await person("Pat Private", `priv-${tag}`);
    const secret = await work("Song F");
    await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER", false), secret, priv]);
    await member(priv, ids.bandH, 1987, 1988);
    const show = await addShow({ slug: `1987-01-01-${tag}`, year: 1987, month: 1, day: 1, bandId: ids.bandH });
    await addSegment(await addSet(show, await listValue("set_types", "name", `set ${tag}`, { displayName: "" })), "a", { workId: secret });
    expect(await sangAt(db, { id: priv, key: `priv-${tag}` })).toEqual([]);
  });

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

describe("one read per record per request", () => {
  it("reads a show once for the metadata and the page", async () => {
    queries = 0;
    await getPublicShow(`1985-01-01-${tag}`, counting);
    const first = queries;
    expect(first).toBeGreaterThan(0);
    await getPublicShow(`1985-01-01-${tag}`, counting);
    expect(queries).toBe(first);
  });

  it("reads a person page once for the metadata and the page", async () => {
    queries = 0;
    await getPublicPersonPage(`melton-${tag}-${tag}`, 1, counting);
    const first = queries;
    await getPublicPersonPage(`melton-${tag}-${tag}`, 1, counting);
    expect(queries).toBe(first);
  });
});
