import { cache } from "react";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { compareNames } from "@/lib/order/names";
import {
  loadAllBands,
  loadBandCounts,
  loadBandMemberCounts,
  loadBandMembers,
  loadBandShowLabels,
  loadBandSetOnlyShowIds,
  loadBandShowOrder,
  loadPublicBandAddresses,
  loadPublicBandRow,
  loadWorksWrittenFor,
  publicBandExists as bandExists,
  type BandLineRow,
} from "./band-queries";
import type { PublicBandList, PublicBandPage, PublicBandRow } from "./band-types";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { buildMentions, buildWrittenAbout } from "./show-more";
import { loadMentions, loadWrittenAbout } from "./show-more-queries";
import { loadPublicNotes } from "./show-queries";
import { instrumentNames, memberInstruments } from "@/lib/membership/instruments";
import { buildLinks, dateOf } from "./work";
import { loadWorkLinks } from "./work-queries";
import { isShown } from "@/lib/data/visibility";
import { allBandBillLines, billLinesFor } from "@/lib/data/bills";
import { buildBill } from "./bill";
import { getTimelineCards } from "@/lib/data/cards";
import { endShowIds } from "./cards";

/** An act that only shared a bill with Hunter: not his band, and no counted show of its own. The list and the band page share it. */
function isBillAct(band: { isHunterBand: boolean; shows: number; sharedBills: number }): boolean {
  return !band.isHunterBand && band.shows === 0 && band.sharedBills > 0;
}

/**
 * The band list (A5.1): every public band with a counted show, with its members, in two groups.
 * Hunter's own bands come first, the bands he sat in with second. A band with no counted show is
 * left out; if it shared a bill with Hunter's act, it is in the third group, the acts, with its bill
 * line. Four queries, whatever the number of bands.
 */
export async function listPublicBands(db: PrismaClient = getPrisma()): Promise<PublicBandList> {
  const [bands, shows, members, bills] = await Promise.all([loadAllBands(db), loadBandCounts(db), loadBandMemberCounts(db), allBandBillLines(db)]);
  const showCount = new Map(shows.map((row) => [row.bandId, row.total]));
  const memberCount = new Map(members.map((row) => [row.bandId, row.total]));
  const rows = bands.flatMap((band: BandLineRow): PublicBandRow[] =>
    isShown(band)
      ? [
          {
            id: band.id,
            slug: band.slug,
            name: band.name,
            isHunterBand: band.isHunterBand,
            shows: showCount.get(band.id) ?? 0,
            members: memberCount.get(band.id) ?? 0,
          },
        ]
      : [],
  );
  const played = rows.filter((row) => row.shows > 0);
  const sorted = (own: boolean) => played.filter((row) => row.isHunterBand === own).sort((a, b) => b.shows - a.shows || compareNames(a.name, b.name));
  const acts = rows
    .filter((row) => isBillAct({ ...row, sharedBills: bills.get(row.id)?.shared ?? 0 }))
    .map((row) => ({ ...row, shared: bills.get(row.id)?.shared ?? 0, openedFor: bills.get(row.id)?.openedFor ?? 0 }))
    .sort((a, b) => b.shared - a.shared || compareNames(a.name, b.name));
  return { own: sorted(true), sitIn: sorted(false), acts };
}

/**
 * Everything a band page needs, by slug. Null when no public band has the slug. Every show
 * in date order, as show cards. A fixed number of queries, whatever the number of shows or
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
  // The shows that need a label: the first and last, and the shared bills. The page's shows are cards.
  // The page lists every listed show (item 189); its total, first and last count only the counted ones.
  const order = listed.filter((row) => row.counted);
  const wanted = new Set([...endShowIds(order), ...billLines.sharedShowIds, ...setOnlyIds]);
  const [labelRows, shows] = await Promise.all([loadBandShowLabels(db, [...wanted]), getTimelineCards(listed.map((row) => row.showId), db)]);
  const labels = await showLabelsFor(db, labelRows);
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
    listedShows: listed.length,
    first: labelOf1(order[0]?.showId),
    last: labelOf1(order.at(-1)?.showId),
    shows: { rows: shows },
    setOnlyShows: setOnlyIds.flatMap((id) => {
      const show = labelOf1(id);
      return show ? [show] : [];
    }),
    worksWrittenFor: works.map((work) => ({ id: work.id, title: work.title, slug: work.slug, certainty: work.writtenForCertainty })),
    bill,
    billAct: isBillAct({ isHunterBand: band.isHunterBand, shows: order.length + setOnlyIds.length, sharedBills: bill.shared }),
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

/** True when a public band has this slug, for the proxy's 404. */
export function publicBandExists(slug: string, db: PrismaClient = getPrisma()): Promise<boolean> {
  return bandExists(slug, db);
}

/** The address and last change of every public band with a slug, for the sitemap. */
export async function listPublicBandAddresses(db: PrismaClient = getPrisma()): Promise<{ slug: string; updatedAt: Date }[]> {
  const rows = await loadPublicBandAddresses(db);
  return rows.flatMap((row) => (row.slug ? [{ slug: row.slug, updatedAt: row.updatedAt }] : []));
}
