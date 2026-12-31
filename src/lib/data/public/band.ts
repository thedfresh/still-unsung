import { cache } from "react";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { sortByName } from "@/lib/order/names";
import {
  loadAllBands,
  loadBandMembers,
  loadBandShowFacts,
  loadBandShowLabels,
  loadBandSetOnlyShowIds,
  loadBandShowOrder,
  loadPublicBandAddresses,
  loadPublicBandRow,
  loadPublicPeopleByIds,
  loadWorksWrittenFor,
  publicBandExists as bandExists,
  type BandLineRow,
} from "./band-queries";
import type { PublicBandList, PublicBandPage, PublicBandShows, PublicBillAct } from "./band-types";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { buildMentions, buildWrittenAbout } from "./show-more";
import { loadMentions, loadWrittenAbout } from "./show-more-queries";
import { loadPublicNotes } from "./show-queries";
import { instrumentNames, memberInstruments } from "@/lib/membership/instruments";
import { buildLinks, dateOf } from "./work";
import { loadWorkLinks } from "./work-queries";
import { isShown } from "@/lib/data/visibility";
import { bandSection } from "@/lib/band-group";
import { allActsOnBills, billLinesFor } from "@/lib/data/bills";
import { buildBill } from "./bill";
import { bandViewOf } from "@/lib/bands/band-views";
import type { SearchParams } from "@/lib/lists/query";
import { entrySize } from "@/lib/records/entry-size";
import { bandBar } from "@/lib/shows/record-bars";
import { endShowIds } from "./cards";
import { readListedShows } from "./chosen-shows";
import { recordFilters } from "./record-shows";

/** The acts that shared a bill with Hunter's act, public ones only, by name. */
async function listBillActs(db: PrismaClient, bands: BandLineRow[]): Promise<PublicBillAct[]> {
  const found = await allActsOnBills(db);
  const people = new Map((await loadPublicPeopleByIds(db, found.flatMap(({ act }) => ("personId" in act ? [act.personId] : [])))).map((row) => [row.id, row]));
  const shown = new Map(bands.filter(isShown).map((band) => [band.id, band]));
  const acts = found.flatMap(({ act, shared }): PublicBillAct[] => {
    const isBand = "bandId" in act;
    const record = isBand ? shown.get(act.bandId) : people.get(act.personId);
    return record ? [{ kind: isBand ? "Band" : "Person", id: record.id, slug: record.slug, name: record.name, shared }] : [];
  });
  return sortByName(acts, (act) => act.name);
}

/**
 * The band list: every public band with a listed show, as cards in the sections of `bandSection`,
 * and every act that shared a bill with Hunter's act. A band whose only show is a studio
 * session is listed too; a band that only played a set at another band's show is not. The main
 * bands are in order of their shows, the other cards in the order of their first show. A fixed
 * number of queries, whatever the number of bands.
 */
export async function listPublicBands(db: PrismaClient = getPrisma()): Promise<PublicBandList> {
  const [bands, facts] = await Promise.all([loadAllBands(db), loadBandShowFacts(db)]);
  const shown = new Map(bands.filter(isShown).map((band) => [band.id, band]));
  const list: PublicBandList = { main: [], other: [], sitIn: [], acts: await listBillActs(db, bands) };
  for (const { bandId, shows, first, last } of facts) {
    const band = shown.get(bandId);
    if (!band) continue;
    const { id, slug, name, isHunterBand } = band;
    const section = bandSection({ slug, isHunterBand, first });
    list[section === "sit-in" ? "sitIn" : section].push({ id, slug, name, isHunterBand, shows, first, last });
  }
  list.main.sort((a, b) => b.shows - a.shows);
  return list;
}

/**
 * Everything a band page needs but its shows' rows, by slug. Null when no public band has the
 * slug. `listed` holds every show in date order; `getPublicBandShows` reads what the page draws of
 * them. A fixed number of queries, whatever the number of shows or
 * members; the count is in `tests/db/public-bands.test.ts`.
 */
async function readPublicBandPage(slug: string, db: PrismaClient): Promise<PublicBandPage | null> {
  const band = await loadPublicBandRow(db, slug);
  if (!band || band.slug === null) return null;
  const [listed, setOnlyIds, memberRows, works, billLines, noteRows, aboutRows, mentionRows, linkRows] = await Promise.all([
    loadBandShowOrder(db, band.id),
    loadBandSetOnlyShowIds(db, band.id),
    loadBandMembers(db, band.id),
    loadWorksWrittenFor(db, band.id),
    billLinesFor(db, { bandId: band.id }),
    loadPublicNotes(db, [band.id]),
    loadWrittenAbout(db, band.id),
    loadMentions(db, band.id),
    loadWorkLinks(db, band.id),
  ]);
  // The shows that need a label: the first and last, and the shared bills.
  // The page lists every listed show (item 189); its total, first and last count every one (item 224).
  const order = listed;
  const wanted = new Set([...endShowIds(order), ...billLines.sharedShowIds, ...setOnlyIds]);
  const labels = await showLabelsFor(db, await loadBandShowLabels(db, [...wanted]));
  const labelOf1 = (id: number | undefined) => labels.get(id ?? -1) ?? null;
  const bill = buildBill(billLines, labelOf1);
  return {
    id: band.id,
    slug: band.slug,
    name: band.name,
    isHunterBand: band.isHunterBand,
    members: memberRows.map((row) => ({
      id: row.id,
      person: { id: row.person.id, slug: row.person.slug, name: row.person.name },
      instruments: memberInstruments(instrumentNames(row.instruments), instrumentNames(row.person.defaultInstruments)),
      sings: row.sings,
      date: dateOf(row),
      certainty: row.dateCertainty,
    })),
    totalShows: order.length,
    first: labelOf1(order[0]?.showId),
    last: labelOf1(order.at(-1)?.showId),
    listed: listed.map((row) => row.showId),
    setOnlyShows: setOnlyIds.flatMap((id) => {
      const show = labelOf1(id);
      return show ? [show] : [];
    }),
    worksWrittenFor: works.map((work) => ({ id: work.id, title: work.title, slug: work.slug, certainty: work.writtenForCertainty })),
    bill,
    // An act that only shared a bill: not his band, and with no show or set of its own here.
    billAct: !band.isHunterBand && listed.length + setOnlyIds.length === 0 && bill.shared > 0,
    notes: noteRows.map((row) => row.note),
    writtenAbout: buildWrittenAbout(aboutRows),
    mentionedIn: buildMentions(mentionRows),
    links: buildLinks(linkRows),
    pageText: band.entity.pageText,
    updatedAt: band.updatedAt,
  };
}

const bandPageOnce = cache(readPublicBandPage);

/** The band page, read once per request: `generateMetadata` and the page share the one read (HSA-301). */
export function getPublicBandPage(slug: string, db: PrismaClient = getPrisma()): Promise<PublicBandPage | null> {
  return bandPageOnce(slug, db);
}

/**
 * What a band page reads of its shows, for its size, tab and filters: the page and the speed check
 * both call this. Only a page with many shows has tabs (`entrySize`); its "Shows" tab reads no
 * setlist. A page with a few always lists their setlists.
 */
export async function getPublicBandShows(band: PublicBandPage, params: SearchParams, db: PrismaClient = getPrisma()): Promise<PublicBandShows> {
  const tab = entrySize(band.totalShows) === "many" ? bandViewOf(params) : null;
  const [list, filters] = await Promise.all([readListedShows(band.listed, tab !== "dates", db), recordFilters(bandBar(band, tab ?? "dates"), params, db)]);
  return { tab, list, filters };
}

/** True when a public band has this slug, for the proxy's 404. */
export function publicBandExists(slug: string, db: PrismaClient = getPrisma()): Promise<boolean> {
  return bandExists(slug, db);
}

/** The address and last change of every public band with a slug, for the sitemap. */
export async function listPublicBandAddresses(db: PrismaClient = getPrisma()): Promise<{ slug: string; updatedAt: Date }[]> {
  const rows = await loadPublicBandAddresses(db);
  return rows.flatMap((row) => (row.slug ? [{ slug: row.slug, updatedAt: row.updatedAt }] : []));
}
