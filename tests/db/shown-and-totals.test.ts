import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { allWorkSummaries, songPerformances } from "@/lib/data/counting";
import { getPublicBandPage } from "@/lib/data/public/band";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { getPublicPlacePage } from "@/lib/data/public/place";
import { listPublicPlaces } from "@/lib/data/public/place-list";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { getPrisma } from "@/lib/db";
import { placeListParamsSchema } from "@/lib/validation/place-list";
import { songListParamsSchema } from "@/lib/validation/song-list";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, listValue, row, songWorkKind, testSetType } from "../support/show-builder";

const db = getPrisma();

/**
 * Every public show is listed, and the show totals count every show that took place with Hunter
 * there, whatever its type (HSA-650; data-model items 222 to 224). Invented data.
 */
let tag: string;

beforeEach(async () => {
  await resetDatabase(db);
  tag = randomBytes(4).toString("hex");
});

async function venue(slug: string, name: string): Promise<number> {
  const kind = await listValue("place_kinds", "name", "hall");
  const id = await entity("PLACE");
  await query(`INSERT INTO places (id, "placeKindId", slug, "updatedAt") VALUES ($1, $2, $3, now())`, [id, kind, slug]);
  await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), id, name, 1]);
  return id;
}

async function typed(showId: number, name: string, includeInStats: boolean): Promise<void> {
  const type = await listValue("show_types", "name", `${name} ${tag}`, { includeInStats });
  await query(`UPDATE shows SET "showTypeId" = $1 WHERE id = $2`, [type, showId]);
}

describe("places and show totals", () => {
  it("lists a venue whose only show is a studio session, and totals every show that took place with Hunter", async () => {
    const studioOnly = await venue(`studio-only-${tag}`, `Studio A ${tag}`);
    const studio = await addShow({ slug: `s-studio-${tag}`, year: 1968, month: 9, day: 12, placeId: studioOnly });
    await typed(studio, "Studio Session", false);

    const mixed = await venue(`mixed-${tag}`, `Mixed Hall ${tag}`);
    await addShow({ slug: `s-concert-${tag}`, year: 1970, month: 1, day: 1, placeId: mixed });
    const session = await addShow({ slug: `s-session-${tag}`, year: 1970, month: 1, day: 2, placeId: mixed });
    await typed(session, "Studio Session", false);
    const interview = await addShow({ slug: `s-interview-${tag}`, year: 1970, month: 1, day: 3, placeId: mixed });
    await typed(interview, "Interview", false);
    await addShow({ slug: `s-canceled-${tag}`, year: 1970, month: 1, day: 4, placeId: mixed, status: "CANCELED" });
    await addShow({ slug: `s-spurious-${tag}`, year: 1970, month: 1, day: 5, placeId: mixed, status: "SPURIOUS" });
    const without = await addShow({ slug: `s-without-${tag}`, year: 1970, month: 1, day: 6, placeId: mixed });
    const hunter = await row("people", ["id", "name", "key"], [await entity("PERSON"), "Robert Hunter", "robert-hunter"]);
    await row("lineup_entries", ["id", "personId", "showId", "absent"], [await entity("LINEUP_ENTRY"), hunter, without, true]);

    const list = await listPublicPlaces(placeListParamsSchema.parse({}), db);
    const named = (name: string) => list.rows.find((one) => one.name === name);
    expect(named(`Studio A ${tag}`)?.shows).toBe(1);
    // A concert, a session and an interview: three. The canceled, spurious and Hunter-less dates are in no total.
    expect(named(`Mixed Hall ${tag}`)?.shows).toBe(3);
    const page = await getPublicPlacePage(`mixed-${tag}`, db);
    expect(page?.totalShows).toBe(3);
    expect(page?.shows.rows).toHaveLength(3);
  });
});

describe("a song's counts and its 'Played with' names", () => {
  it("keeps the times played, and finds a song by the people of a studio session", async () => {
    const kind = await songWorkKind();
    const setType = await testSetType(tag);
    const clementine = await entity("WORK");
    await row("works", ["id", "title", "slug", "workKindId", "otherNames", "shownOtherNames", "matchSpellings"], [clementine, `Clementine ${tag}`, `clementine-${tag}`, kind, [], [], []]);

    const concert = await addShow({ slug: `c-concert-${tag}`, year: 1970, month: 1, day: 1 });
    await addSet(concert, setType).then((setId) => addSegment(setId, "a", { workId: clementine }));
    const session = await addShow({ slug: `c-session-${tag}`, year: 1968, month: 9, day: 12 });
    await typed(session, "Studio Session", false);
    await addSet(session, setType).then((setId) => addSegment(setId, "a", { workId: clementine }));

    // A band that played only at the session has a page and a name in the list.
    const band = await entity("BAND");
    await row("bands", ["id", "name", "slug", "isHunterBand"], [band, `Session Band ${tag}`, `session-band-${tag}`, false]);
    await query(`UPDATE shows SET "bandId" = $1 WHERE id = $2`, [band, session]);

    // Times played do not change: the session is not a count.
    expect((await allWorkSummaries(db)).get(clementine)?.timesPlayed).toBe(1);
    // But the song was performed at both shows.
    expect((await songPerformances(db)).filter((one) => one.workId === clementine).map((one) => one.showId).sort()).toEqual([concert, session].sort());

    const songs = await listPublicSongs(songListParamsSchema.parse({}), db);
    expect(songs.names.with.map((name) => name.label)).toContain(`Session Band ${tag}`);
    expect(songs.rows.find((one) => one.slug === `clementine-${tag}`)?.plays).toBe(1);

    // With that band picked, the song reads as heard at the session only, though it has a play elsewhere.
    const session1968 = { plays: 0, heardOnly: [`studio session ${tag}`], first: { slug: `c-session-${tag}` }, last: { slug: `c-session-${tag}` } };
    const picked = await listPublicSongs(songListParamsSchema.parse({ with: `band:session-band-${tag}` }), db);
    expect(picked.rows).toEqual([expect.objectContaining({ slug: `clementine-${tag}` })]);
    expect(picked.rows[0]).toMatchObject(session1968);

    // The same for a person who sang it only at the session.
    const singer = await entity("PERSON");
    await row("people", ["id", "name", "slug", "key"], [singer, `Session Singer ${tag}`, `session-singer-${tag}`, `session-singer-${tag}`]);
    await query(`INSERT INTO vocal_entries (id, "segmentId", "personId", role, "updatedAt") SELECT $1, g.id, $2, 'LEAD', now() FROM segments g JOIN sets s ON s.id = g."setId" WHERE s."showId" = $3`, [await entity("VOCAL_ENTRY"), singer, session]);
    const sung = await listPublicSongs(songListParamsSchema.parse({ sang: `session-singer-${tag}` }), db);
    expect(sung.rows).toHaveLength(1);
    expect(sung.rows[0]).toMatchObject(session1968);
  });

  it("lists a singer heard only at a studio session, and no singer of a canceled date", async () => {
    const kind = await songWorkKind();
    const setType = await testSetType(tag);
    const sungAt = async (name: string, day: number, extra: Record<string, unknown> = {}) => {
      const person = await entity("PERSON");
      await row("people", ["id", "name", "slug", "key"], [person, `${name} ${tag}`, `${name}-${tag}`, `${name}-${tag}`]);
      const song = await entity("WORK");
      await row("works", ["id", "title", "slug", "workKindId", "otherNames", "shownOtherNames", "matchSpellings"], [song, `${name} Tune ${tag}`, `${name}-tune-${tag}`, kind, [], [], []]);
      await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), song, person]);
      const show = await addShow({ slug: `v-${name}-${tag}`, year: 1972, month: 3, day, ...extra });
      await row("lineup_entries", ["id", "personId", "showId"], [await entity("LINEUP_ENTRY"), person, show]);
      await addSet(show, setType).then((setId) => addSegment(setId, "a", { workId: song }));
      return show;
    };
    await typed(await sungAt("studio-singer", 1), "Studio Session", false);
    await sungAt("canceled-singer", 2, { status: "CANCELED" });

    const all = await listPublicSongs(songListParamsSchema.parse({}), db);
    const sang = all.names.sang.map((name) => name.label);
    expect(sang).toContain(`studio-singer ${tag}`);
    expect(sang).not.toContain(`canceled-singer ${tag}`);
    // The session is not a play: only the filter's names changed.
    expect(all.rows.find((one) => one.slug === `studio-singer-tune-${tag}`)?.plays ?? 0).toBe(0);
  });

  it("keeps gaps, the debut and the last play on the counted shows only", async () => {
    const kind = await songWorkKind();
    const setType = await testSetType(tag);
    const song = await entity("WORK");
    await row("works", ["id", "title", "slug", "workKindId", "otherNames", "shownOtherNames", "matchSpellings"], [song, `Gap Song ${tag}`, `gap-song-${tag}`, kind, [], [], []]);
    const first = await addShow({ slug: `g-first-${tag}`, year: 1970, month: 1, day: 1 });
    const studio = await addShow({ slug: `g-studio-${tag}`, year: 1969, month: 1, day: 1 });
    await typed(studio, "Studio Session", false);
    const last = await addShow({ slug: `g-last-${tag}`, year: 1971, month: 1, day: 1 });
    for (const showId of [first, studio, last]) await addSet(showId, setType).then((setId) => addSegment(setId, "a", { workId: song }));
    const summary = (await allWorkSummaries(db)).get(song);
    expect(summary?.timesPlayed).toBe(2);
    expect(summary?.showIds).toEqual([first, last]);
  });
});

describe("band and person totals", () => {
  it("count every show that took place with Hunter, and leave out a canceled, a spurious and a Hunter-less date", async () => {
    const band = await entity("BAND");
    await row("bands", ["id", "name", "slug", "isHunterBand"], [band, `Totals Band ${tag}`, `totals-band-${tag}`, true]);
    const show = (name: string, day: number, extra: Record<string, unknown> = {}) => addShow({ slug: `t-${name}-${tag}`, year: 1971, month: 2, day, bandId: band, ...extra });
    await show("concert", 1);
    const session = await show("session", 2);
    await typed(session, "Studio Session", false);
    await show("canceled", 3, { status: "CANCELED" });
    await show("spurious", 4, { status: "SPURIOUS" });
    const without = await show("without", 5);
    const hunter = await row("people", ["id", "name", "key"], [await entity("PERSON"), "Robert Hunter", "robert-hunter"]);
    await row("lineup_entries", ["id", "personId", "showId", "absent"], [await entity("LINEUP_ENTRY"), hunter, without, true]);

    const person = await entity("PERSON");
    await row("people", ["id", "name", "slug", "key"], [person, `Totals Person ${tag}`, `totals-person-${tag}`, `totals-person-${tag}`]);
    await query(`INSERT INTO lineup_entries (id, "personId", "bandId", "dateYear", "updatedAt") VALUES ($1, $2, $3, 1971, now())`, [await entity("LINEUP_ENTRY"), person, band]);

    const bandPage = await getPublicBandPage(`totals-band-${tag}`, db);
    expect(bandPage?.totalShows).toBe(2);
    expect(bandPage?.shows.rows).toHaveLength(2);
    const personPage = await getPublicPersonPage(`totals-person-${tag}`, db);
    expect(personPage?.totalShows).toBe(2);
    expect(personPage?.shows.rows).toHaveLength(2);
  });
});
