import { cache } from "react";
import { showTypeNote } from "@/lib/data/wording";
import { showBandTheme } from "@/lib/band-theme";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { compareNames } from "@/lib/order/names";
import { cutPage } from "@/lib/lists/pages";
import { appearancesOf, showsByBand, type Appearance } from "@/lib/people/appearances";
import { loadBandShowLabels, loadBandsByIds, type BandLineRow } from "./band-queries";
import type {
  PublicBandLink,
  PublicPersonBand,
  PublicPersonCredit,
  PublicPersonPage,
  PublicPersonShow,
  PublicSungWork,
} from "./band-types";
import {
  loadListedShowFacts,
  loadLineupFacts,
  loadPersonCredits,
  loadPublicPersonAddresses,
  loadPublicPersonRow,
  publicPersonExists as personExists,
  type PersonCreditRow,
} from "./person-queries";
import { showLabelsFor } from "@/lib/data/labels/place-chain";
import { buildMentions, buildWrittenAbout } from "./show-more";
import { loadMentions, loadWrittenAbout } from "./show-more-queries";
import { loadPublicNotes } from "./show-queries";
import type { PublicCertainty } from "./show-types";
import { buildLinks } from "./work";
import { loadWorkLinks } from "./work-queries";
import { sangAt, songsSungByShow, type SangAtRow } from "@/lib/data/membership";
import { showIndex } from "@/lib/data/order";
import { isHunterKey } from "@/lib/people/hunter";
import { isShown } from "@/lib/data/visibility";
import { billLinesFor } from "@/lib/data/bills";
import { buildBill } from "./bill";

/** A list longer than 200 rows is split into pages (CONVENTIONS section 8). */
export const PERSON_SHOWS_PER_PAGE = 200;

/** A band as a line, or null when the band is private: a private band never shows. */
export function bandLink(band: BandLineRow | undefined): PublicBandLink | null {
  return isShown(band) ? { id: band.id, slug: band.slug, name: band.name, isHunterBand: band.isHunterBand } : null;
}

/** The unique values, in the order first seen. */
export function uniqueInOrder(values: string[]): string[] {
  return [...new Set(values)];
}

/** What a person sang (the counting module's `sangAt`): most shows first, then by title. */
function buildSang(rows: SangAtRow[]): PublicSungWork[] {
  return rows.map(({ workId, title, slug, shows, roles }) => ({ workId, title, slug, shows, roles })).sort((a, b) => b.shows - a.shows || compareNames(a.title, b.title));
}

function buildCredits(rows: PersonCreditRow[]): PublicPersonCredit[] {
  return rows.map((row) => ({
    id: row.id,
    work: { title: row.work?.title ?? "", slug: row.work?.slug ?? null },
    role: row.role.name,
    kind: row.kind,
    certainty: row.certainty,
  }));
}

/**
 * Everything a person page needs, by slug. Null when no public person has the slug. The shows come
 * from the lineup rules (`appearancesOf`): a member of a band on the show's date, or a guest; one
 * page of them, in date order. A fixed number of queries (13 on a person who is not Hunter), whatever the number of
 * shows. The email is never selected.
 */
async function readPublicPersonPage(slug: string, page: number, db: PrismaClient): Promise<PublicPersonPage | null> {
  const person = await loadPublicPersonRow(db, slug);
  if (!person || person.slug === null) return null;
  // The person's lineup entries are read once and shared by the shows, the bands and the "sang" list.
  const lineupRead = loadLineupFacts(db, person.id);
  const [index, entries, shows, sungRows, creditRows, billLines, noteRows, aboutRows, mentionRows, linkRows] = await Promise.all([
    showIndex(db),
    lineupRead,
    loadListedShowFacts(db),
    sangAt(db, person, lineupRead),
    loadPersonCredits(db, person.id),
    billLinesFor(db, { personId: person.id }),
    loadPublicNotes(db, [person.id]),
    loadWrittenAbout(db, person.id),
    loadMentions(db, person.id),
    loadWorkLinks(db, person.id),
  ]);
  // The page lists every listed show (item 189); its totals, first and last count only the counted ones.
  const listed = new Set(shows.map((show) => show.id));
  const counted = new Set(shows.flatMap((show) => (show.counted ? [show.id] : [])));
  const kindOf = new Map(shows.flatMap((show) => (show.counted ? [] : [[show.id, showTypeNote(show.showType)] as const])));
  const found = appearancesOf(entries, showsByBand(shows), listed);
  // Every listed show is one Hunter played at, so his appearances are all of them (data-model items 127 and 189).
  // The lineup rows keep their instruments; the other shows are "member" of a Hunter band or with no band, else "guest".
  if (isHunterKey(person.key)) {
    const have = new Set(found.map((row) => row.showId));
    for (const show of shows) {
      if (have.has(show.id)) continue;
      const member = show.bandId === null || show.isHunterBand;
      found.push({ showId: show.id, role: member ? "member" : "guest", bandId: member ? show.bandId : null, instruments: [], sings: false, certainty: "CONFIRMED" });
    }
  }
  const appearances = index.sort(found, (a) => a.showId);
  const countedRows = appearances.filter((row) => counted.has(row.showId));
  // A guest has no band of their own on a row: the row shows the band of the show (one batch, no extra query).
  const showBand = new Map(shows.map((show) => [show.id, show.bandId]));
  const bandIdOf = (row: Appearance): number | null => row.bandId ?? showBand.get(row.showId) ?? null;
  const bandIds = [...new Set([...entries.flatMap((entry) => (entry.bandId === null ? [] : [entry.bandId])), ...appearances.flatMap((a) => { const id = bandIdOf(a); return id === null ? [] : [id]; }), ...shows.flatMap((show) => (show.bandId === null ? [] : [show.bandId]))])];
  const bands = new Map((await loadBandsByIds(db, bandIds)).map((band) => [band.id, band]));

  const { rows: shown, page: current, pages } = cutPage(appearances, page, PERSON_SHOWS_PER_PAGE);
  const wanted = new Set<number>(shown.map((row) => row.showId));
  for (const row of [countedRows[0], countedRows.at(-1)]) if (row) wanted.add(row.showId);
  for (const id of billLines.sharedShowIds) wanted.add(id);
  const labelRows = await loadBandShowLabels(db, [...wanted]);
  const labels = await showLabelsFor(db, labelRows);
  // The songs on each row come from the "sang at" read above: no query per row.
  const sungAt = songsSungByShow(sungRows);
  const rowFor = (row: Appearance): PublicPersonShow[] => {
    const show = labels.get(row.showId);
    if (!show) return [];
    const band = bandLink(bands.get(bandIdOf(row) ?? -1));
    return [{ show, role: row.role, band, showBand: showBandTheme(bands.get(showBand.get(row.showId) ?? -1)), instruments: row.instruments, sings: row.sings, certainty: row.certainty as PublicCertainty, kind: kindOf.get(row.showId) ?? null, sang: sungAt.get(row.showId) ?? [] }];
  };
  const memberOf: PublicPersonBand[] = entries.flatMap((entry) => {
    const band = bandLink(bands.get(entry.bandId ?? -1));
    if (!band || entry.absent) return [];
    const { dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay } = entry;
    const date = { dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay, dateAsWritten: null, dateCertainty: "CONFIRMED" as const };
    return [{ id: entry.id, band, instruments: entry.instruments, sings: entry.sings, date }];
  });
  const notes = noteRows.map((row) => row.note);
  return {
    id: person.id,
    slug: person.slug,
    name: person.name,
    instruments: uniqueInOrder([
      ...person.defaultInstruments.map((row) => row.instrument.displayName),
      ...entries.flatMap((entry) => entry.instruments),
    ]),
    bands: memberOf,
    totalShows: countedRows.length,
    listedShows: appearances.length,
    asMember: countedRows.filter((row) => row.role === "member").length,
    asGuest: countedRows.filter((row) => row.role === "guest").length,
    bandCount: new Set(countedRows.flatMap((row) => { const band = bandLink(bands.get(bandIdOf(row) ?? -1)); return band ? [band.id] : []; })).size,
    first: labels.get(countedRows[0]?.showId ?? -1) ?? null,
    last: labels.get(countedRows.at(-1)?.showId ?? -1) ?? null,
    shows: { rows: shown.flatMap(rowFor), page: current, pages },
    sang: buildSang(sungRows),
    credits: buildCredits(creditRows),
    bill: buildBill(billLines, (id) => labels.get(id) ?? null),
    notes,
    writtenAbout: buildWrittenAbout(aboutRows),
    mentionedIn: buildMentions(mentionRows),
    links: buildLinks(linkRows),
    pageText: person.entity.pageText,
    updatedAt: person.updatedAt,
  };
}

const personPageOnce = cache(readPublicPersonPage);

/** The person page, read once per request: `generateMetadata` and the page share the one read (HSA-301). */
export function getPublicPersonPage(slug: string, page = 1, db: PrismaClient = getPrisma()): Promise<PublicPersonPage | null> {
  return personPageOnce(slug, page, db);
}

/** True when a public person has this slug, for the proxy's 404. */
export function publicPersonExists(slug: string, db: PrismaClient = getPrisma()): Promise<boolean> {
  return personExists(slug, db);
}

/** The address and last change of every public person with a slug, for the sitemap. */
export async function listPublicPersonAddresses(db: PrismaClient = getPrisma()): Promise<{ slug: string; updatedAt: Date }[]> {
  const rows = await loadPublicPersonAddresses(db);
  return rows.flatMap((row) => (row.slug ? [{ slug: row.slug, updatedAt: row.updatedAt }] : []));
}
