import type { PrismaClient } from "@/generated/prisma/client";
import { bandGroup } from "@/lib/band-group";
import { addressOf, resolve } from "@/lib/data/addresses";
import { nameToldApart, tree } from "@/lib/data/places";
import { matchNames } from "@/lib/data/search/names";
import { visibleWhere } from "@/lib/data/visibility";
import { isVenueKind } from "@/lib/data/wording";
import { foldName } from "@/lib/fold-name";
import { publicHref } from "@/lib/record-links";
import type { ListPick, PickKey } from "@/lib/shows/link-filters";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { findPlaces, findWho, findWorks, publicBands, type NameMatchRow } from "./public-list-find";

/**
 * The records that the show list's `who`, `place` and `song` name (HSA-674). A value that is a
 * record's own address part (`box-of-rain`, `band:comfort`) names that record, by the site's one
 * address rule (`resolve`): only a public record, and an old address part finds the record today.
 * Any other text is an older address: every record whose name holds it (`public-list-find.ts`).
 */

/** What the filters of an address name: the IDs to filter by (null: not set) and the names to show. */
export interface PickedRecords {
  workIds: number[] | null;
  placeIds: number[] | null;
  who: { bandIds: number[]; personIds: number[] } | null;
  picks: ListPick[];
}

type PickedKind = "Work" | "Place" | "Band" | "Person";

/** The public record at an address part, one redirect followed, or null. */
async function recordAt(db: PrismaClient, kind: PickedKind, slug: string): Promise<number | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  let path = addressOf(kind, slug);
  for (let hop = 0; path !== null && hop < 2; hop += 1) {
    const answer = await resolve(path, db);
    if (answer.type === "record") return answer.kind === kind ? answer.id : null;
    path = answer.type === "redirect" ? answer.to : null;
  }
  return null;
}

/** A filter whose text names several records, or none: the text in quotes. */
const asText = (key: PickKey, text: string, found: number): ListPick => ({ key, value: text, label: `“${text}”`, found });

/** The label of a song as a pick from a list: its title, told apart from another song of that title. */
async function songPick(db: PrismaClient, id: number): Promise<ListPick | null> {
  const work = await db.work.findUnique({ where: { id }, select: { title: true, slug: true } });
  if (!work?.slug) return null;
  const hits = await matchNames(db, { text: work.title, kinds: ["work"], viewer: "public", scope: "shown", limit: 100 });
  const page = publicHref("Work", work.slug);
  return { key: "song", value: work.slug, label: hits.find((hit) => hit.id === id)?.label ?? work.title, found: 1, songs: page ? [page] : [] };
}

async function placePick(db: PrismaClient, id: number): Promise<ListPick | null> {
  const places = await tree(db);
  const place = places.byId.get(id);
  const label = nameToldApart(places, id);
  return place?.slug && label ? { key: "place", value: place.slug, label, found: 1, venue: isVenueKind(place.kind) } : null;
}

async function bandPick(db: PrismaClient, id: number): Promise<ListPick | null> {
  const band = (await publicBands(db)).find((one) => one.id === id);
  return band?.slug ? { key: "who", value: `band:${band.slug}`, label: band.displayName ?? band.name, found: 1, group: bandGroup(band) } : null;
}

async function personPick(db: PrismaClient, id: number): Promise<ListPick | null> {
  const person = await db.person.findFirst({ where: { AND: [visibleWhere("person"), { id }] }, select: { name: true, slug: true } });
  return person?.slug ? { key: "who", value: `person:${person.slug}`, label: person.name, found: 1 } : null;
}

/** The pick of the records an older address's text found: the one record's own pick, else the text. */
async function pickOfMatches(key: PickKey, text: string, rows: readonly NameMatchRow[], one: (id: number) => Promise<ListPick | null>): Promise<ListPick> {
  const single = rows.length === 1 && rows[0].slug !== null ? await one(rows[0].id) : null;
  return single ?? asText(key, text, rows.length);
}

/** `song`, as the song it names, or the songs whose title holds the text. */
async function pickSong(db: PrismaClient, text: string): Promise<{ ids: number[]; pick: ListPick }> {
  const id = await recordAt(db, "Work", text);
  const exact = id === null ? null : await songPick(db, id);
  if (id !== null && exact) return { ids: [id], pick: exact };
  const rows = foldName(text) === "" ? [] : await findWorks(db, foldName(text));
  const pick = await pickOfMatches("song", text, rows, (one) => songPick(db, one));
  const pages = rows.flatMap((row) => publicHref("Work", row.slug) ?? []);
  return { ids: rows.map((row) => row.id), pick: { ...pick, songs: pick.songs ?? pages } };
}

/** `place`, as the place it names, or the places whose name holds the text. */
async function pickPlace(db: PrismaClient, text: string): Promise<{ ids: number[]; pick: ListPick }> {
  const id = await recordAt(db, "Place", text);
  const exact = id === null ? null : await placePick(db, id);
  if (id !== null && exact) return { ids: [id], pick: exact };
  const rows = foldName(text) === "" ? [] : await findPlaces(db, foldName(text));
  return { ids: rows.map((row) => row.id), pick: await pickOfMatches("place", text, rows, (one) => placePick(db, one)) };
}

/** `who`: "band:" or "person:" and the record's own address part, or the bands and people whose name holds the text. */
async function pickWho(db: PrismaClient, text: string): Promise<{ bandIds: number[]; personIds: number[]; pick: ListPick }> {
  const [, kind, slug] = /^(band|person):(.+)$/.exec(text) ?? [];
  if (kind && slug) {
    const id = await recordAt(db, kind === "band" ? "Band" : "Person", slug);
    const exact = id === null ? null : await (kind === "band" ? bandPick(db, id) : personPick(db, id));
    if (id !== null && exact) return { bandIds: kind === "band" ? [id] : [], personIds: kind === "band" ? [] : [id], pick: exact };
    return { bandIds: [], personIds: [], pick: { ...asText("who", slug, 0), value: text } };
  }
  const { people, bands } = foldName(text) === "" ? { people: [], bands: [] } : await findWho(db, foldName(text));
  const pick = await pickOfMatches("who", text, [...bands, ...people], (id) => (bands.length === 1 ? bandPick(db, id) : personPick(db, id)));
  return { bandIds: bands.map((row) => row.id), personIds: people.map((row) => row.id), pick };
}

/** The records of an address's `who`, `place` and `song`, with their names in the filter row's order. */
export async function pickedRecords(query: Pick<ShowListQuery, PickKey>, db: PrismaClient): Promise<PickedRecords> {
  const [who, place, song] = await Promise.all([query.who ? pickWho(db, query.who) : null, query.place ? pickPlace(db, query.place) : null, query.song ? pickSong(db, query.song) : null]);
  return {
    workIds: song?.ids ?? null,
    placeIds: place?.ids ?? null,
    who: who && { bandIds: who.bandIds, personIds: who.personIds },
    picks: [who, place, song].flatMap((one) => (one ? [one.pick] : [])),
  };
}
