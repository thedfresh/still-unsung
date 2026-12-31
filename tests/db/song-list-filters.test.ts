import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { allWorkSummaries } from "@/lib/data/counting";
import { sangAt } from "@/lib/data/membership";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { getPrisma } from "@/lib/db";
import { parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";
import { WRITER_KINDS } from "@/lib/data/labels";
import { isPlainList } from "@/lib/lists/address";
import { SONGS_LIST } from "@/lib/works/song-list";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, addSong, entity, listValue, row, songWorkKind } from "../support/show-builder";

// The song list: only songs Hunter performed, and the three filters. Invented data only.

const db = getPrisma();

const titles = async (params: Record<string, string>) => (await listPublicSongs(parseQuery(songListParamsSchema, params), db)).rows.map((song) => song.title).sort();

beforeAll(async () => {
  await resetDatabase(db);
  const kind = await songWorkKind();
  const wordsRole = await listValue("credit_roles", "name", "words");
  const person = async (name: string, key: string, isPublic = true) => {
    const id = await entity("PERSON", isPublic);
    await row("people", ["id", "name", "key", "slug"], [id, name, key, key]);
    return id;
  };
  const hunter = await person("Robert Hunter", "robert-hunter");
  const pat = await person("Pat Other", "pat-other");
  const sam = await person("Sam Singer", "sam-singer");
  const song = async (title: string, writers: number[], traditional = false) => {
    const id = await entity("WORK");
    await row("works", ["id", "title", "slug", "workKindId", "traditional"], [id, title, title.toLowerCase().replace(/ /g, "-"), kind, traditional]);
    for (const [position, personId] of writers.entries()) {
      await row("credits", ["id", "workId", "personId", "roleId", "kind", "position"], [await entity("CREDIT"), id, personId, wordsRole, "ATTRIBUTED", position + 1]);
    }
    return id;
  };
  const alpha = await song("Alpha Hunter", [hunter]);
  const beta = await song("Beta Both", [hunter, pat]);
  const gamma = await song("Gamma Other", [pat]);
  const delta = await song("Delta Trad", [], true);
  await song("Epsilon Never", [hunter]);
  const zeta = await song("Zeta Fragment", [hunter]);
  const eta = await song("Eta Quoted", [hunter]);
  const ghost = await person("Gil Ghost", "gil-ghost");
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), beta, sam]);
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), gamma, ghost]);
  const comfortId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [comfortId, "Comfort", "comfort", true]);
  const main = await listValue("set_types", "name", "main", { displayName: "" });
  await row("lineup_entries", ["id", "personId", "bandId", "dateYear", "dateEndYear"], [await entity("LINEUP_ENTRY"), sam, comfortId, 1981, 1981]);
  // A private person in the same lineup, who sings a song by default too.
  const vic = await person("Vic Hidden", "vic-hidden", false);
  await row("lineup_entries", ["id", "personId", "bandId", "dateYear", "dateEndYear"], [await entity("LINEUP_ENTRY"), vic, comfortId, 1981, 1981]);
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), delta, vic]);
  // A public band with no show: no name to pick.
  await row("bands", ["id", "name", "slug", "isHunterBand"], [await entity("BAND"), "Idle Band", "idle-band", false]);
  await addSetlist(await addShow({ slug: "1980-02-04", year: 1980, month: 2, day: 4 }), main, [{ workId: alpha }, { workId: gamma }]);
  await addSetlist(await addShow({ slug: "1981-03-05", year: 1981, month: 3, day: 5, bandId: comfortId }), main, [{ workId: beta }, { workId: delta }]);
  // Heard only (HSA-581): a fragment at two shows, and a quote inside Alpha's play.
  await addSetlist(await addShow({ slug: "1982-01-02", year: 1982, month: 1, day: 2 }), main, [{ workId: zeta, extent: "FRAGMENT" }]);
  const { segmentIds } = await addSetlist(await addShow({ slug: "1983-05-06", year: 1983, month: 5, day: 6 }), main, [{ workId: zeta, extent: "FRAGMENT" }, { workId: alpha }]);
  const quotes = await listValue("reference_kinds", "name", "quotes", { ruleKey: "quotes" });
  await row("references", ["id", "fromId", "toId", "referenceKindId"], [await entity("REFERENCE"), segmentIds[1], eta, quotes]);
});

/** One song of the list under some filters, as its plays, how it was only heard, and its first and last show. */
const numbers = async (title: string, params: Record<string, string>) => {
  const song = (await listPublicSongs(parseQuery(songListParamsSchema, params), db)).rows.find((one) => one.title === title);
  return song && { plays: song.plays, heardOnly: song.heardOnly, first: song.first?.slug, last: song.last?.slug };
};

afterAll(async () => {
  await db.$disconnect();
});

describe("the song list", () => {
  it("lists only songs that were played or heard, and filters by who wrote, who sang and who performed them", async () => {
    expect(await titles({})).toEqual(["Alpha Hunter", "Beta Both", "Delta Trad", "Eta Quoted", "Gamma Other", "Zeta Fragment"]);
    // "Written by" picks a writer by the person's key, or Traditional (HSA-673).
    expect(await titles({ wrote: "robert-hunter" })).toEqual(["Alpha Hunter", "Beta Both", "Eta Quoted", "Zeta Fragment"]);
    expect(await titles({ wrote: "pat-other" })).toEqual(["Beta Both", "Gamma Other"]);
    expect(await titles({ wrote: "traditional" })).toEqual(["Delta Trad"]);
    expect(await titles({ sang: "sam-singer" })).toEqual(["Beta Both"]);
    expect(await titles({ with: "band:comfort" })).toEqual(["Beta Both", "Delta Trad"]);
    expect(await titles({ with: "person:sam-singer" })).toEqual(["Beta Both", "Delta Trad"]);
    expect(await titles({ with: "band:comfort", wrote: "pat-other" })).toEqual(["Beta Both"]);
  });

  it("gives each song its writers words first, and the writers to pick from with Traditional; an old writer kind is no filter", async () => {
    const { rows, names } = await listPublicSongs(parseQuery(songListParamsSchema, {}), db);
    const of = (title: string) => rows.find((song) => song.title === title)?.writtenBy.text;
    expect([of("Alpha Hunter"), of("Beta Both"), of("Gamma Other"), of("Delta Trad")]).toEqual(["Hunter", "Hunter/Other", "Other", "Traditional"]);
    expect(names.wrote).toEqual([
      // Each with the songs it leaves that have a counted play: Hunter's fragment and quote do not count, as beside the box.
      { value: "pat-other", label: "Pat Other", count: 2 },
      { value: "robert-hunter", label: "Robert Hunter", count: 2 },
      { value: "traditional", label: "Traditional", count: 1 },
    ]);
    expect(await titles({ wrote: "hunter-and-others" })).toEqual(await titles({}));
  });

  describe("the quick \"who wrote it\" choices (HSA-682)", () => {
    const list = (params: Record<string, string>) => listPublicSongs(parseQuery(songListParamsSchema, params), db);
    const counts = async (params: Record<string, string>) => Object.fromEntries((await list(params)).groups.options.map((one) => [one.value, one.count]));

    it("puts each song with a writer in one group: Hunter alone finds only the songs he wrote alone", async () => {
      expect(await titles({ group: "hunter" })).toEqual(["Alpha Hunter", "Eta Quoted", "Zeta Fragment"]);
      expect(await titles({ group: "hunter-and-others" })).toEqual(["Beta Both"]);
      expect(await titles({ group: "others" })).toEqual(["Gamma Other"]);
      expect(await titles({ group: "traditional" })).toEqual(["Delta Trad"]);
      const grouped = (await Promise.all(WRITER_KINDS.map((group) => titles({ group })))).flat().sort();
      expect(grouped).toEqual(await titles({}));
      // A value that is not a group is no filter.
      expect(await titles({ group: "hunter-alone" })).toEqual(await titles({}));
    });

    it("gives the four groups in order with their words, their counts, and the one on", async () => {
      const plain = await list({});
      expect(plain.groups).toEqual({
        options: [
          // Hunter's fragment and quote do not count beside a song with a counted play, as beside the box.
          { value: "hunter", label: "Hunter", count: 1 },
          { value: "hunter-and-others", label: "Hunter with others", count: 1 },
          { value: "others", label: "Non-Hunter", count: 1 },
          { value: "traditional", label: "Traditional", count: 1 },
        ],
        on: null,
      });
      expect((await list({ group: "others" })).groups.on).toBe("others");
      // A group is the "Written by" pill's other form: its counts ignore it, and follow the other pills.
      expect(await counts({ group: "others" })).toEqual(await counts({}));
      expect(await counts({ with: "band:comfort" })).toEqual({ hunter: 0, "hunter-and-others": 1, others: 0, traditional: 1 });
      expect(await counts({ sang: "sam-singer" })).toEqual({ hunter: 0, "hunter-and-others": 1, others: 0, traditional: 0 });
    });

    it("combines a group with the search, \"Sung by\" and \"Band or player\"", async () => {
      expect(await titles({ group: "hunter-and-others", with: "band:comfort" })).toEqual(["Beta Both"]);
      expect(await titles({ group: "traditional", with: "person:sam-singer" })).toEqual(["Delta Trad"]);
      expect(await titles({ group: "traditional", sang: "sam-singer" })).toEqual([]);
      expect(await titles({ group: "hunter", q: "alpha" })).toEqual(["Alpha Hunter"]);
      // The header's setlists and years follow the group: Gamma, once in 1980.
      expect((await list({ group: "others" })).picked).toEqual({ setlists: 1, span: { first: 1980, last: 1980 } });
    });

    it("never has a writer and a group both on: a writer picked wins, and the group is off", async () => {
      const both = await list({ group: "hunter", wrote: "pat-other" });
      expect(both.rows.map((song) => song.title).sort()).toEqual(["Beta Both", "Gamma Other"]);
      expect(both.groups.on).toBeNull();
    });

    it("keeps a filtered address out of the search index", () => {
      expect(isPlainList(SONGS_LIST, parseQuery(songListParamsSchema, { group: "hunter" }))).toBe(false);
      expect(isPlainList(SONGS_LIST, parseQuery(songListParamsSchema, {}))).toBe(true);
    });
  });

  it("gives the header the setlists and years of the picked plays only, and none with no name picked (HSA-673)", async () => {
    expect((await listPublicSongs(parseQuery(songListParamsSchema, {}), db)).picked).toBeNull();
    // Sam sang Beta Both at one show in 1981: not the archive's setlists and years.
    const sung = await listPublicSongs(parseQuery(songListParamsSchema, { sang: "sam-singer" }), db);
    expect(sung.picked).toEqual({ setlists: 1, span: { first: 1981, last: 1981 } });
    // Pat wrote Gamma (1980) and Beta (1981): two shows. A quote or a fragment is not a setlist.
    const written = await listPublicSongs(parseQuery(songListParamsSchema, { wrote: "pat-other" }), db);
    expect(written.picked).toEqual({ setlists: 2, span: { first: 1980, last: 1981 } });
  });

  it("picks one record: a value that is not a name of the list is no filter (user, 2026-12-23)", async () => {
    const all = await titles({});
    // Part of a name is not a pick, and a person's slug is not a band's.
    expect(await titles({ sang: "Sam" })).toEqual(all);
    expect(await titles({ with: "comfort" })).toEqual(all);
    expect(await titles({ with: "band:sam-singer" })).toEqual(all);
  });

  it("gives the names to pick from: public singers, then the bands with a show and the people of a lineup, never Hunter or a private person", async () => {
    const { names } = await listPublicSongs(parseQuery(songListParamsSchema, {}), db);
    expect(names.sang).toEqual([
      { value: "robert-hunter", label: "Robert Hunter", count: 3 },
      { value: "sam-singer", label: "Sam Singer", count: 1 },
    ]);
    expect(names.with).toEqual([
      { value: "band:comfort", label: "Comfort", group: "Bands", count: 2 },
      { value: "person:sam-singer", label: "Sam Singer", group: "People", count: 2 },
    ]);
    expect(JSON.stringify(names)).not.toMatch(/Vic|vic-hidden|Idle/);
    expect(await titles({ sang: "vic-hidden" })).toEqual(await titles({}));
  });

  it("keeps a pick that a second pick leaves no song: the list is empty, and the name stays in its pill (HSA-673)", async () => {
    // Sam sang none of the traditional songs: no song, not all of Sam's songs.
    const none = await listPublicSongs(parseQuery(songListParamsSchema, { wrote: "traditional", sang: "sam-singer" }), db);
    expect(none.rows).toEqual([]);
    expect(none.names.wrote.find((one) => one.value === "traditional")).toMatchObject({ count: 0 });
    expect(none.names.sang.find((one) => one.value === "sam-singer")).toMatchObject({ count: 0 });
    // Two picks that share a song list it.
    expect(await titles({ wrote: "traditional", with: "person:sam-singer" })).toEqual(["Delta Trad"]);
  });

  it("gives each name the count of songs it leaves, which follows the other pills, Band or player too (HSA-673)", async () => {
    const counts = (names: { value: string; count?: number }[]) => Object.fromEntries(names.map((one) => [one.value, one.count]));
    const { names } = await listPublicSongs(parseQuery(songListParamsSchema, { with: "band:comfort" }), db);
    // With Comfort: Beta Both (Hunter and Pat) and Delta Trad; Hunter's Alpha and Pat's Gamma are not Comfort's.
    expect(counts(names.wrote)).toEqual({ "pat-other": 1, "robert-hunter": 1, traditional: 1 });
    // Sam sang Beta Both; Hunter sang Delta Trad, as Vic is not public.
    expect(counts(names.sang)).toEqual({ "robert-hunter": 1, "sam-singer": 1 });
    // A writer's pick narrows the names of "Band or player" too.
    expect(counts((await listPublicSongs(parseQuery(songListParamsSchema, { wrote: "traditional" }), db)).names.with)).toEqual({ "band:comfort": 1, "person:sam-singer": 1 });
  });

  it("lists a song only heard with no plays, how it was heard, and its first and last show where heard (HSA-581)", async () => {
    const { rows } = await listPublicSongs(parseQuery(songListParamsSchema, {}), db);
    const of = (title: string) => rows.find((song) => song.title === title)!;
    expect(of("Zeta Fragment")).toMatchObject({ plays: 0, heardOnly: ["fragment"], first: { slug: "1982-01-02" }, last: { slug: "1983-05-06" } });
    expect(of("Eta Quoted")).toMatchObject({ plays: 0, heardOnly: ["quote"], first: { slug: "1983-05-06" }, last: { slug: "1983-05-06" } });
    // A song with a counted play keeps its plays and dates, and no pill.
    expect(of("Alpha Hunter")).toMatchObject({ plays: 2, heardOnly: [], first: { slug: "1980-02-04" }, last: { slug: "1983-05-06" } });
  });

  // Beta Both: Sam sings it with Comfort in 1981 and 1984, a guest sings it with Comfort in 1985 (a
  // fragment by Sam in the same show), and Hunter sings it alone in 1979 and 1986.
  describe("the numbers follow the picked name (user, 2026-12-29)", () => {
    beforeAll(async () => {
      const id = async (table: string, column: string, value: string) => (await query<{ id: number }>(`SELECT id FROM ${table} WHERE "${column}" = $1`, [value]))[0].id;
      const [beta, comfort, sam, main] = [await id("works", "slug", "beta-both"), await id("bands", "slug", "comfort"), await id("people", "slug", "sam-singer"), await listValue("set_types", "name", "main", { displayName: "" })];
      const guest = await entity("PERSON");
      await row("people", ["id", "name", "key", "slug"], [guest, "Gwen Guest", "gwen-guest", "gwen-guest"]);
      const lead = async (segmentId: number, personId: number) => query(`INSERT INTO vocal_entries (id, "segmentId", "personId", role, "updatedAt") VALUES ($1, $2, $3, 'LEAD', now())`, [await entity("VOCAL_ENTRY"), segmentId, personId]);
      await addSetlist(await addShow({ slug: "1979-01-01", year: 1979, month: 1, day: 1 }), main, [{ workId: beta }]);
      const second = await addSetlist(await addShow({ slug: "1984-01-01", year: 1984, month: 1, day: 1, bandId: comfort }), main, [{ workId: beta }]);
      await lead(second.segmentIds[0], sam);
      const third = await addSetlist(await addShow({ slug: "1985-01-01", year: 1985, month: 1, day: 1, bandId: comfort }), main, [{ workId: beta }, { workId: beta, extent: "FRAGMENT" }]);
      await lead(third.segmentIds[0], guest);
      await lead(third.segmentIds[1], sam);
      await addSetlist(await addShow({ slug: "1986-01-01", year: 1986, month: 1, day: 1 }), main, [{ workId: beta }]);
      // Gwen sings only a fragment of Alpha, a song with counted plays by Hunter.
      const alpha = await id("works", "slug", "alpha-hunter");
      const heard = await addSetlist(await addShow({ slug: "1987-01-01", year: 1987, month: 1, day: 1 }), main, [{ workId: alpha, extent: "FRAGMENT" }]);
      await lead(heard.segmentIds[0], guest);
    });

    it("gives every play with no name picked", async () => {
      expect(await numbers("Beta Both", {})).toEqual({ plays: 5, heardOnly: [], first: "1979-01-01", last: "1986-01-01" });
    });

    it("gives the plays the person sang, the same count as the person's page", async () => {
      expect(await numbers("Beta Both", { sang: "sam-singer" })).toEqual({ plays: 2, heardOnly: [], first: "1981-03-05", last: "1984-01-01" });
      expect(await numbers("Beta Both", { sang: "gwen-guest" })).toEqual({ plays: 1, heardOnly: [], first: "1985-01-01", last: "1985-01-01" });
      expect(await numbers("Beta Both", { sang: "robert-hunter" })).toEqual({ plays: 2, heardOnly: [], first: "1979-01-01", last: "1986-01-01" });
      for (const key of ["sam-singer", "gwen-guest", "robert-hunter"]) {
        const person = await db.person.findFirstOrThrow({ where: { key }, select: { id: true, key: true } });
        const own = (await sangAt(db, person)).find((song) => song.title === "Beta Both");
        expect((await numbers("Beta Both", { sang: key }))?.plays).toBe(own?.shows);
      }
    });

    it("gives the plays with the band or the person, and with both names the plays that pass both", async () => {
      expect(await numbers("Beta Both", { with: "band:comfort" })).toEqual({ plays: 3, heardOnly: [], first: "1981-03-05", last: "1985-01-01" });
      // Sam is in the lineup in 1981 only.
      expect(await numbers("Beta Both", { with: "person:sam-singer" })).toEqual({ plays: 1, heardOnly: [], first: "1981-03-05", last: "1981-03-05" });
      expect(await numbers("Beta Both", { with: "band:comfort", sang: "gwen-guest" })).toEqual({ plays: 1, heardOnly: [], first: "1985-01-01", last: "1985-01-01" });
      // Hunter sang it, and Comfort played it, but never at one show.
      expect(await numbers("Beta Both", { with: "band:comfort", sang: "robert-hunter" })).toBeUndefined();
    });

    it("reads a song the person sang only as a fragment as only heard, at that show", async () => {
      expect(await numbers("Alpha Hunter", { sang: "gwen-guest" })).toEqual({ plays: 0, heardOnly: ["fragment"], first: "1987-01-01", last: "1987-01-01" });
    });
  });

  it("does not match a default singer who was never in the lineup", async () => {
    expect(await titles({ sang: "gil-ghost" })).toEqual(await titles({}));
    expect((await listPublicSongs(parseQuery(songListParamsSchema, {}), db)).names.sang.map((name) => name.label)).not.toContain("Gil Ghost");
  });
});

// Invented shows of 1990 to 1995. Each person or band is on one song, one set or one show.
describe("the filters work song by song, not show by show (user, 2026-12-29)", () => {
  const songsWith = (name: string) => titles({ with: name });

  beforeAll(async () => {
    const main = await listValue("set_types", "name", "main", { displayName: "" });
    const [one, two, three, four, five] = [await addSong("One Tune"), await addSong("Two Tune"), await addSong("Three Tune"), await addSong("Four Tune"), await addSong("Five Tune")];
    const person = async (name: string) => {
      const [id, key] = [await entity("PERSON"), name.toLowerCase().replace(" ", "-")];
      return row("people", ["id", "name", "key", "slug"], [id, name, key, key]);
    };
    const band = async (name: string, isPublic = true) => row("bands", ["id", "name", "slug", "isHunterBand"], [await entity("BAND", isPublic), name, name.toLowerCase().replace(" ", "-"), false]);
    const lineup = async (personId: number, at: "bandId" | "showId" | "setId" | "segmentId", id: number, absent = false) => row("lineup_entries", ["id", "personId", at, "absent"], [await entity("LINEUP_ENTRY"), personId, id, absent]);
    const lead = async (segmentId: number, personId: number) => row("vocal_entries", ["id", "segmentId", "personId", "role"], [await entity("VOCAL_ENTRY"), segmentId, personId, "LEAD"]);
    const bandOfSet = (setId: number, bandId: number) => query(`UPDATE sets SET "bandId" = $1 WHERE id = $2`, [bandId, setId]);

    // 1990: a show of no band. Dan is on one song, Sue on the second set, Wes on the whole show.
    const tribute = await addShow({ slug: "1990-01-01", year: 1990, month: 1, day: 1 });
    const first = await addSetlist(tribute, main, [{ workId: one }, { workId: two }]);
    const second = await addSetlist(tribute, main, [{ workId: three }, { workId: four }]);
    const [dan, sue, wes] = [await person("Dan Song"), await person("Sue Set"), await person("Wes Whole")];
    await lineup(dan, "segmentId", first.segmentIds[0]);
    await lead(first.segmentIds[0], dan);
    await lineup(sue, "setId", second.setId);
    await lineup(wes, "showId", tribute);

    // 1991: a show of the Host Band, with a set by the Visitors and a set by a private band. Max is a
    // member of the Host Band who sat out one song; Abe is one who missed the show but for one song.
    const [host, visitors, hidden] = [await band("Host Band"), await band("Visitors"), await band("Hidden Band", false)];
    const shared = await addShow({ slug: "1991-01-01", year: 1991, month: 1, day: 1, bandId: host });
    const own = await addSetlist(shared, main, [{ workId: one }, { workId: two }]);
    const theirs = await addSetlist(shared, main, [{ workId: three }]);
    const unnamed = await addSetlist(shared, main, [{ workId: four }]);
    await bandOfSet(theirs.setId, visitors);
    await bandOfSet(unnamed.setId, hidden);
    const [max, abe, vera] = [await person("Max Member"), await person("Abe Absent"), await person("Vera Visitor")];
    await lineup(max, "bandId", host);
    await lineup(max, "segmentId", own.segmentIds[1], true);
    await lineup(abe, "bandId", host);
    await lineup(abe, "showId", shared, true);
    await lineup(abe, "segmentId", own.segmentIds[0]);
    await lineup(vera, "bandId", visitors);
    // Hal played it all, so the Host Band played Two Tune without the other two.
    await lineup(await person("Hal Host"), "bandId", host);

    // 1992: a show billed as the Billed Band, whose one set is by the Visitors.
    const billed = await addShow({ slug: "1992-01-01", year: 1992, month: 1, day: 1, bandId: await band("Billed Band") });
    await bandOfSet((await addSetlist(billed, main, [{ workId: four }])).setId, visitors);

    // 1993: One Tune twice, Lee singing the first and Kit playing on the second. Kit is on a fragment
    // of Two Tune, beside a whole Two Tune without him, and on a Three Tune that quotes Five Tune.
    const [lee, kit] = [await person("Lee Lead"), await person("Kit Keys")];
    const twice = await addSetlist(await addShow({ slug: "1993-01-01", year: 1993, month: 1, day: 1 }), main, [{ workId: one }, { workId: one }, { workId: two }, { workId: two, extent: "FRAGMENT" }, { workId: two, extent: "ABORTED" }, { workId: three }]);
    await lead(twice.segmentIds[0], lee);
    for (const at of [1, 3, 5]) await lineup(kit, "segmentId", twice.segmentIds[at]);
    const quotes = await listValue("reference_kinds", "name", "quotes", { ruleKey: "quotes" });
    await row("references", ["id", "fromId", "toId", "referenceKindId"], [await entity("REFERENCE"), twice.segmentIds[5], five, quotes]);

    // 1994: Lee sings Four Tune with Kit.
    const together = await addSetlist(await addShow({ slug: "1994-01-01", year: 1994, month: 1, day: 1 }), main, [{ workId: four }]);
    await lead(together.segmentIds[0], lee);
    await lineup(kit, "segmentId", together.segmentIds[0]);

    // 1995: every member of the Trio but Hunter sat out Two Tune.
    const trio = await band("Trio");
    const alone = await addShow({ slug: "1995-01-01", year: 1995, month: 1, day: 1, bandId: trio });
    const solo = await addSetlist(alone, main, [{ workId: one }, { workId: two }]);
    const [hunter] = await query<{ id: number }>(`SELECT id FROM people WHERE key = 'robert-hunter'`);
    const [tim, tom] = [await person("Tim Trio"), await person("Tom Trio")];
    for (const member of [hunter.id, tim, tom]) await lineup(member, "bandId", trio);
    for (const member of [tim, tom]) await lineup(member, "segmentId", solo.segmentIds[1], true);
  });

  it("finds the one song of a guest on one song", async () => {
    expect(await songsWith("person:dan-song")).toEqual(["One Tune"]);
    expect(await numbers("One Tune", { with: "person:dan-song" })).toEqual({ plays: 1, heardOnly: [], first: "1990-01-01", last: "1990-01-01" });
    expect(await titles({ with: "person:dan-song", sang: "dan-song" })).toEqual(["One Tune"]);
  });

  it("finds the songs of the set for a guest on a set, and every song for a guest on the show", async () => {
    expect(await songsWith("person:sue-set")).toEqual(["Four Tune", "Three Tune"]);
    expect(await songsWith("person:wes-whole")).toEqual(["Four Tune", "One Tune", "Three Tune", "Two Tune"]);
  });

  it("leaves out the song a member sat out, and keeps the one song of a member who missed the rest", async () => {
    expect(await songsWith("person:max-member")).toEqual(["Four Tune", "One Tune"]);
    expect(await songsWith("person:abe-absent")).toEqual(["One Tune"]);
  });

  it("gives a set to its own public band and that band's members, and any other set to the show's band", async () => {
    expect(await songsWith("band:host-band")).toEqual(["Four Tune", "One Tune", "Two Tune"]);
    expect(await songsWith("band:visitors")).toEqual(["Four Tune", "Three Tune"]);
    expect(await songsWith("person:vera-visitor")).toEqual(["Four Tune", "Three Tune"]);
    expect(await numbers("Four Tune", { with: "band:host-band" })).toEqual({ plays: 1, heardOnly: [], first: "1991-01-01", last: "1991-01-01" });
    expect(await numbers("Four Tune", { with: "band:visitors" })).toEqual({ plays: 1, heardOnly: [], first: "1992-01-01", last: "1992-01-01" });
  });

  it("leaves out of a band's songs the one Hunter played alone in its set (user, 2026-12-30)", async () => {
    expect(await songsWith("band:trio")).toEqual(["One Tune"]);
    expect(await titles({ with: "band:trio", sang: "robert-hunter" })).toEqual(["One Tune"]);
  });

  it("asks one performance to pass both names, not one show", async () => {
    expect(await titles({ sang: "lee-lead" })).toEqual(["Four Tune", "One Tune"]);
    expect(await numbers("One Tune", { with: "person:kit-keys" })).toEqual({ plays: 1, heardOnly: [], first: "1993-01-01", last: "1993-01-01" });
    expect(await titles({ sang: "lee-lead", with: "person:kit-keys" })).toEqual(["Four Tune"]);
  });

  it("reads a song as only heard when no counted play passes, with how it was heard in those performances only", async () => {
    expect(await numbers("Two Tune", { with: "person:kit-keys" })).toEqual({ plays: 0, heardOnly: ["fragment"], first: "1993-01-01", last: "1993-01-01" });
    // A quote has the lineup of the segment that quotes it, and no singer.
    expect(await numbers("Five Tune", { with: "person:kit-keys" })).toEqual({ plays: 0, heardOnly: ["quote"], first: "1993-01-01", last: "1993-01-01" });
    expect(await numbers("Five Tune", { sang: "robert-hunter" })).toBeUndefined();
  });

  it("offers each name that finds a song, and no other", async () => {
    const { names } = await listPublicSongs(parseQuery(songListParamsSchema, {}), db);
    expect(names.with.map((name) => name.label)).toEqual(["Comfort", "Host Band", "Trio", "Visitors", "Abe Absent", "Dan Song", "Hal Host", "Kit Keys", "Max Member", "Sam Singer", "Sue Set", "Tim Trio", "Tom Trio", "Vera Visitor", "Wes Whole"]);
    for (const name of names.with) expect((await songsWith(name.value)).length, name.label).toBeGreaterThan(0);
    for (const name of names.sang) expect((await titles({ sang: name.value })).length, name.label).toBeGreaterThan(0);
  });

  it("counts the plays of `allWorkSummaries` with no name picked", async () => {
    const { rows } = await listPublicSongs(parseQuery(songListParamsSchema, {}), db);
    const summaries = await allWorkSummaries(db);
    expect(new Map(rows.filter((song) => song.plays > 0).map((song) => [song.id, song.plays]))).toEqual(new Map([...summaries].map(([id, one]) => [id, one.timesPlayed])));
  });
});
