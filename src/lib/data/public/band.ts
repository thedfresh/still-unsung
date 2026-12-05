import { cache } from "react";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { cutPage } from "@/lib/lists/pages";
import { compareNames } from "@/lib/order/names";
import {
  loadAllBands,
  loadBandCounts,
  loadBandMemberCounts,
  loadBandMembers,
  loadBandShowLabels,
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
import { buildLinks, dateOf } from "./work";
import { loadWorkLinks } from "./work-queries";
import { isShown } from "@/lib/data/visibility";
import { allBandBillLines, billLinesFor } from "@/lib/data/bills";
import { buildBill } from "./bill";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const BAND_SHOWS_PER_PAGE = 200;

/**
 * The band list (A5.1, P11): every public band with a counted show, with its members, in two groups.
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
    .filter((row) => row.shows === 0 && !row.isHunterBand && bills.has(row.id))
    .map((row) => ({ ...row, shared: bills.get(row.id)?.shared ?? 0, openedFor: bills.get(row.id)?.openedFor ?? 0 }))
    .sort((a, b) => b.shared - a.shared || compareNames(a.name, b.name));
  return { own: sorted(true), sitIn: sorted(false), acts };
}

/**
 * Everything a band page needs, by slug. Null when no public band has the slug. One page of shows
 * in date order. A fixed number of queries (nine at most), whatever the number of shows or members.
 */
async function readPublicBandPage(slug: string, page: number, db: PrismaClient): Promise<PublicBandPage | null> {
  const band = await loadPublicBandRow(db, slug);
  if (!band || band.slug === null) return null;
  const [order, memberRows, works, billLines, noteRows, aboutRows, mentionRows, linkRows] = await Promise.all([
    loadBandShowOrder(db, band.id),
    loadBandMembers(db, band.id),
    loadWorksWrittenFor(db, band.id),
    billLinesFor(db, { bandId: band.id }),
    loadPublicNotes(db, [band.id]),
    loadWrittenAbout(db, band.id),
    loadMentions(db, band.id),
    loadWorkLinks(db, band.id),
  ]);
  const { rows: shown, page: current, pages } = cutPage(order, page, BAND_SHOWS_PER_PAGE);
  const wanted = new Set<number>(shown.map((row) => row.showId));
  for (const row of [order[0], order.at(-1)]) if (row) wanted.add(row.showId);
  for (const id of billLines.sharedShowIds) wanted.add(id);
  const labelRows = await loadBandShowLabels(db, [...wanted]);
  const byShow = new Map(labelRows.map((row) => [row.id, row]));
  const labels = await showLabelsFor(db, labelRows);
  const labelOf1 = (id: number | undefined) => labels.get(id ?? -1) ?? null;
  return {
    id: band.id,
    slug: band.slug,
    name: band.name,
    isHunterBand: band.isHunterBand,
    members: memberRows.map((row) => ({
      id: row.id,
      person: { id: row.person.id, slug: row.person.slug, name: row.person.name },
      instruments: row.instruments.map((item) => item.instrument.displayName),
      sings: row.sings,
      date: dateOf(row),
      certainty: row.dateCertainty,
    })),
    totalShows: order.length,
    first: labelOf1(order[0]?.showId),
    last: labelOf1(order.at(-1)?.showId),
    shows: {
      rows: shown.flatMap((item) => {
        const row = byShow.get(item.showId);
        const show = labels.get(item.showId);
        return row && show ? [{ show, billedAs: row.billedAs }] : [];
      }),
      page: current,
      pages,
    },
    worksWrittenFor: works.map((work) => ({ id: work.id, title: work.title, slug: work.slug, certainty: work.writtenForCertainty })),
    bill: buildBill(billLines, labelOf1),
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
export function getPublicBandPage(slug: string, page = 1, db: PrismaClient = getPrisma()): Promise<PublicBandPage | null> {
  return bandPageOnce(slug, page, db);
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
