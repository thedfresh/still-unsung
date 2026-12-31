import { beforeEach, describe, expect, it } from "vitest";
import { showPickOptions } from "@/lib/data/public/show-list-picks";
import { listPublicShows } from "@/lib/data/public/show-list";
import { getPrisma } from "@/lib/db";
import { PLAIN_SHOW_LIST, SHOW_PICK_WORDS } from "@/lib/shows/show-list";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { query } from "../support/auth-fixtures";
import { addShow, entity, row } from "../support/show-builder";
import { resetDatabase } from "../support/reset-database";
import { seedShowList, type ShowListFixture } from "../support/public-show-list-seed";

// The show list's pickers (HSA-679): each name's count follows every other filter, a pick that
// leaves no show stays offered, and two names that read alike can be told apart.

const db = getPrisma();
let fixture: ShowListFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedShowList({ year: 1977 });
});

const options = (key: "who" | "place" | "song", over: Partial<ShowListQuery> = {}) => showPickOptions(key, { ...PLAIN_SHOW_LIST, ...over }, db);
const countOf = async (key: "who" | "place" | "song", value: string, over: Partial<ShowListQuery> = {}) => (await options(key, over)).find((option) => option.value === value)?.count;

async function place(name: string, slug: string, parentId: number | null): Promise<number> {
  const id = await entity("PLACE");
  await row("places", ["id", "parentId", "slug"], [id, parentId, slug]);
  await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), id, name, 1]);
  return id;
}

describe("the show list's pickers", () => {
  it("counts a song's shows, and the counts follow the other filters, the browser's too", async () => {
    const { alpha } = fixture.slugs;
    // Alpha is played at shows 2 and 4; show 5 has only a fragment, which is not a play.
    expect(await countOf("song", alpha)).toBe(2);
    expect(await countOf("song", alpha, { who: `band:${fixture.slugs.bandA}` })).toBe(1);
    expect(await countOf("song", alpha, { date: `${fixture.year}-03` })).toBe(1);
  });

  it("counts a band's shows under a picked song and a place's shows under a picked band", async () => {
    expect(await countOf("who", `band:${fixture.slugs.bandA}`, { song: fixture.slugs.alpha })).toBe(1);
    // Testville holds the Hall: shows 2, 4 and 5 (show 6 was canceled, show 7 is private).
    expect(await countOf("place", `testville-${fixture.tag}`)).toBe(3);
    expect(await countOf("place", fixture.slugs.hall, { who: `band:${fixture.slugs.bandA}` })).toBe(2);
  });

  it("counts what the list then shows, with the shows that weren't too, and gives the most shows first", async () => {
    for (const all of [false, true]) {
      for (const key of ["who", "place", "song"] as const) {
        const names = await options(key, { all });
        expect(names.length).toBeGreaterThan(0);
        for (const { value, count } of names) expect((await listPublicShows({ ...PLAIN_SHOW_LIST, all, [key]: value }, db)).total, `${key}=${value} all=${all}`).toBe(count);
      }
      const places = (await options("place", { all })).map((name) => name.count);
      expect(places).toEqual([...places].sort((a, b) => b - a));
    }
    // Show 6 was canceled: it is at the Hall, by band A.
    expect(await countOf("place", fixture.slugs.hall, { all: true })).toBe((await countOf("place", fixture.slugs.hall))! + 1);
  });

  it("keeps the picked name when the other filters leave it no show, and offers no other name with none", async () => {
    // Band B plays shows 1 and 3; Alpha is at shows 2 and 4.
    const songs = await options("song", { who: `band:${fixture.slugs.bandB}`, song: fixture.slugs.alpha });
    expect(songs.find((option) => option.value === fixture.slugs.alpha)?.count).toBe(0);
    expect(songs.every((option) => option.count > 0 || option.value === fixture.slugs.alpha)).toBe(true);
  });

  it("tells two places of one name apart by the place each is in", async () => {
    const tag = fixture.tag;
    const oregon = await place(`Oregon ${tag}`, `oregon-${tag}`, null);
    const maine = await place(`Maine ${tag}`, `maine-${tag}`, null);
    const west = await place(`Portland ${tag}`, `portland-or-${tag}`, oregon);
    const east = await place(`Portland ${tag}`, `portland-me-${tag}`, maine);
    await addShow({ slug: `${fixture.year}-11-01-portland-or-${tag}`, year: fixture.year, month: 11, day: 1, placeId: west });
    await addShow({ slug: `${fixture.year}-11-02-portland-me-${tag}`, year: fixture.year, month: 11, day: 2, placeId: east });
    const labels = (await options("place")).filter((option) => option.value.startsWith("portland-")).map((option) => option.label);
    expect(labels.sort()).toEqual([`Portland ${tag}, Maine ${tag}`, `Portland ${tag}, Oregon ${tag}`]);
  });

  it("tells a band and a person of one name apart, bands first", async () => {
    const name = fixture.names.bandA;
    const [{ id: bandId }] = await query<{ id: number }>(`SELECT id FROM bands WHERE slug = $1`, [fixture.slugs.bandA]);
    const person = await entity("PERSON");
    const slug = `same-name-${fixture.tag}`;
    await row("people", ["id", "name", "key", "slug", "email"], [person, name, `key-${person}`, slug, `${slug}@example.test`]);
    await row("lineup_entries", ["id", "personId", "bandId"], [await entity("LINEUP_ENTRY"), person, bandId]);
    const who = await options("who");
    const band = who.findIndex((option) => option.value === `band:${fixture.slugs.bandA}`);
    const player = who.findIndex((option) => option.value === `person:${slug}`);
    expect(who[band]).toMatchObject({ label: SHOW_PICK_WORDS.asBand(name), group: SHOW_PICK_WORDS.bands });
    expect(who[player]).toMatchObject({ label: SHOW_PICK_WORDS.asPerson(name), group: SHOW_PICK_WORDS.people });
    expect(band).toBeLessThan(player);
  });
});
