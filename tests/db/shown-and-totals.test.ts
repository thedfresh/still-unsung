import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { performedShowsByWork, allWorkSummaries } from "@/lib/data/counting";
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
    expect(page?.listedShows).toBe(3);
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
    expect([...((await performedShowsByWork(db)).get(clementine) ?? [])].sort()).toEqual([concert, session].sort());

    const songs = await listPublicSongs(songListParamsSchema.parse({}), db);
    expect(songs.names.with.map((name) => name.label)).toContain(`Session Band ${tag}`);
    expect(songs.rows.find((one) => one.slug === `clementine-${tag}`)?.plays).toBe(1);
  });
});
