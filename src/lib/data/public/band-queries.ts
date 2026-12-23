import type { PrismaClient } from "@/generated/prisma/client";
import { bandListedShows, bandSetOnlyListedShowIds, type ListedShowRow } from "@/lib/data/counting";
import { startDateOrderBy } from "@/lib/data/order";
import { ENTITY_FLAG, PAGE_TEXT, allOf, bandPageWhere, personPageWhere, visibleWhere } from "@/lib/data/visibility";
import { sortByName } from "@/lib/order/names";
import { DATE_PARTS, INSTRUMENT_NAMES, JOIN, publicRead, SHOW_LINE } from "./selects";

/**
 * The queries behind the public band pages (HSA-254). Each function is one query. Every select is
 * explicit and lists public fields only.
 *
 * The shows of a band are counted once, in the counting module (`src/lib/data/counting/`): a
 * counted show is the band's when the show names the band (HSA-425). A show where the band only
 * played a set is listed apart and never counted. The page lists every listed show (item 189).
 */
export { bandShowFacts as loadBandShowFacts } from "@/lib/data/counting";

/** The listed shows of one band, in the show order, each marked counted or not. */
export function loadBandShowOrder(db: PrismaClient, bandId: number): Promise<ListedShowRow[]> {
  return bandListedShows(db, bandId);
}

/** The IDs of the listed shows of another band where this band played a set only, in the show order. */
export function loadBandSetOnlyShowIds(db: PrismaClient, bandId: number): Promise<number[]> {
  return bandSetOnlyListedShowIds(db, bandId);
}

/** The band's name and flags. Public fields only. */
const BAND_LINE = { id: true, slug: true, name: true, isHunterBand: true, ...ENTITY_FLAG } as const;

/** The band page's own row, by slug. Null when no band with a page (`bandPageWhere`) has the slug. */
export function loadPublicBandRow(db: PrismaClient, slug: string) {
  return db.band.findFirst({ ...JOIN, where: allOf(bandPageWhere(), { slug }), select: { ...BAND_LINE, ...PAGE_TEXT, updatedAt: true } });
}

/** Bands as lines. The slug is null for a band with no page (`bandPageWhere`), so no link leads to a missing page. */
async function loadBandLines(db: PrismaClient, where: { id?: { in: number[] } }) {
  const [bands, paged] = await Promise.all([
    db.band.findMany({ ...JOIN, where, orderBy: { id: "asc" }, select: BAND_LINE }),
    db.band.findMany({ where: allOf(bandPageWhere(), where), select: { id: true } }),
  ]);
  const withPage = new Set(paged.map((row) => row.id));
  return bands.map((band) => ({ ...band, slug: withPage.has(band.id) ? band.slug : null }));
}

/** Every band, for the list: the builder drops the private ones. */
export const loadAllBands = (db: PrismaClient) => loadBandLines(db, {});

/** The public people of the IDs given, for the acts of the band list. The slug is null for a person with no page (`personPageWhere`). */
export async function loadPublicPeopleByIds(db: PrismaClient, ids: number[]) {
  const [people, paged] = await Promise.all([
    db.person.findMany({ ...publicRead("person", ids), select: { id: true, name: true } }),
    db.person.findMany({ where: allOf(personPageWhere(), { id: { in: ids } }), select: { id: true, slug: true } }),
  ]);
  const slugs = new Map(paged.map((row) => [row.id, row.slug]));
  return people.map((row) => ({ ...row, slug: slugs.get(row.id) ?? null }));
}

/** Bands by ID, public or not: the builder drops the private ones. */
export const loadBandsByIds = (db: PrismaClient, ids: number[]) => loadBandLines(db, { id: { in: ids } });

/** The public members of a band: public entries of public people, with dates, instruments and the sings flag. */
export function loadBandMembers(db: PrismaClient, bandId: number) {
  return db.lineupEntry.findMany({
    ...JOIN,
    where: { bandId, absent: false, ...visibleWhere("lineupEntry"), person: visibleWhere("person") },
    orderBy: startDateOrderBy(),
    select: {
      id: true,
      ...DATE_PARTS,
      sings: true,
      dateCertainty: true,
      person: { select: { id: true, slug: true, name: true, defaultInstruments: INSTRUMENT_NAMES } },
      instruments: INSTRUMENT_NAMES,
    },
  });
}

/** The public works written for the band (item 55), with the certainty of the claim, in the one name sort. */
export async function loadWorksWrittenFor(db: PrismaClient, bandId: number) {
  const works = await db.work.findMany({
    ...JOIN,
    where: { writtenForBandId: bandId, ...visibleWhere("work") },
    select: { id: true, title: true, slug: true, writtenForCertainty: true },
  });
  return sortByName(works, (work) => work.title);
}

/** What a show line needs from a show: its date, the name it used and what it was billed as. */
export function loadBandShowLabels(db: PrismaClient, ids: number[]) {
  return db.show.findMany({
    ...publicRead("show", ids),
    select: { ...SHOW_LINE, billedAs: true },
  });
}

/** True when a band with a page (`bandPageWhere`) has this slug: one small query, for the proxy's 404. */
export async function publicBandExists(slug: string, db: PrismaClient): Promise<boolean> {
  return (await db.band.count({ where: allOf(bandPageWhere(), { slug }) })) > 0;
}

/** The address and last change of every band with a page (`bandPageWhere`), for the sitemap. */
export function loadPublicBandAddresses(db: PrismaClient) {
  return db.band.findMany({ where: bandPageWhere(), orderBy: { id: "asc" }, select: { slug: true, updatedAt: true } });
}

export type BandLineRow = Awaited<ReturnType<typeof loadAllBands>>[number];
export type PublicBandRowData = NonNullable<Awaited<ReturnType<typeof loadPublicBandRow>>>;
export type BandMemberRow = Awaited<ReturnType<typeof loadBandMembers>>[number];
export type BandShowLabelRow = Awaited<ReturnType<typeof loadBandShowLabels>>[number];
