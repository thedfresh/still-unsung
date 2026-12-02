import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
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
  loadCountedShowFacts,
  loadLineupFacts,
  loadPersonCredits,
  loadPublicPersonAddresses,
  loadPublicPersonRow,
  loadSungSegments,
  publicPersonExists as personExists,
  type PersonCreditRow,
  type SungSegmentRow,
} from "./person-queries";
import { labelOf } from "./place";
import { buildMentions, buildWrittenAbout } from "./show-more";
import { loadMentions, loadWrittenAbout } from "./show-more-queries";
import { loadPublicNotes } from "./show-queries";
import type { PublicCertainty } from "./show-types";
import { buildLinks } from "./work";
import { loadWorkLinks } from "./work-queries";
import { isShown } from "@/lib/data/visibility";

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

/** What a person sang: one line per public work, with the count of counted shows and the parts sung. */
function buildSang(rows: SungSegmentRow[], counted: Set<number>): PublicSungWork[] {
  const byWork = new Map<number, { work: { title: string; slug: string | null }; shows: Set<number>; roles: Set<string> }>();
  for (const row of rows) {
    const work = row.segment.work;
    const showId = row.segment.set.showId;
    if (!work || !counted.has(showId)) continue;
    const entry = byWork.get(work.id) ?? { work, shows: new Set<number>(), roles: new Set<string>() };
    entry.shows.add(showId);
    entry.roles.add(row.role.toLowerCase());
    byWork.set(work.id, entry);
  }
  return [...byWork.entries()]
    .map(([workId, entry]) => ({ workId, title: entry.work.title, slug: entry.work.slug, shows: entry.shows.size, roles: [...entry.roles] }))
    .sort((a, b) => b.shows - a.shows || a.title.localeCompare(b.title));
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

/** Date order of two counted shows, as in the show order. */
const byDate = (a: { dateYear: number | null; dateMonth: number | null; dateDay: number | null; id: number }, b: typeof a) =>
  (a.dateYear ?? 0) - (b.dateYear ?? 0) || (a.dateMonth ?? 0) - (b.dateMonth ?? 0) || (a.dateDay ?? 0) - (b.dateDay ?? 0) || a.id - b.id;

/**
 * Everything a person page needs, by slug. Null when no public person has the slug. The shows come
 * from the lineup rules (`appearancesOf`): a member of a band on the show's date, or a guest; one
 * page of them, in date order. A fixed number of queries (twelve at most), whatever the number of
 * shows. The email is never selected.
 */
export async function getPublicPersonPage(slug: string, page = 1, db: PrismaClient = getPrisma()): Promise<PublicPersonPage | null> {
  const person = await loadPublicPersonRow(db, slug);
  if (!person || person.slug === null) return null;
  const [entries, shows, sungRows, creditRows, noteRows, aboutRows, mentionRows, linkRows] = await Promise.all([
    loadLineupFacts(db, person.id),
    loadCountedShowFacts(db),
    loadSungSegments(db, person.id),
    loadPersonCredits(db, person.id),
    loadPublicNotes(db, [person.id]),
    loadWrittenAbout(db, person.id),
    loadMentions(db, person.id),
    loadWorkLinks(db, person.id),
  ]);
  const showById = new Map(shows.map((show) => [show.id, show]));
  const counted = new Set(showById.keys());
  const appearances = appearancesOf(entries, showsByBand(shows), counted).sort((a, b) => byDate(showById.get(a.showId)!, showById.get(b.showId)!));
  const bandIds = [...new Set([...entries.flatMap((entry) => (entry.bandId === null ? [] : [entry.bandId])), ...appearances.flatMap((a) => (a.bandId === null ? [] : [a.bandId]))])];
  const bands = new Map((await loadBandsByIds(db, bandIds)).map((band) => [band.id, band]));

  const pages = Math.max(1, Math.ceil(appearances.length / PERSON_SHOWS_PER_PAGE));
  const current = Math.min(Math.max(1, page), pages);
  const shown = appearances.slice((current - 1) * PERSON_SHOWS_PER_PAGE, current * PERSON_SHOWS_PER_PAGE);
  const wanted = new Set<number>(shown.map((row) => row.showId));
  for (const row of [appearances[0], appearances.at(-1)]) if (row) wanted.add(row.showId);
  const labelRows = await loadBandShowLabels(db, [...wanted]);
  const labels = new Map(labelRows.map((row) => [row.id, labelOf(row)]));
  const rowFor = (row: Appearance): PublicPersonShow[] => {
    const show = labels.get(row.showId);
    if (!show) return [];
    return [{ show, role: row.role, band: bandLink(bands.get(row.bandId ?? -1)), instruments: row.instruments, sings: row.sings, certainty: row.certainty as PublicCertainty }];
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
    totalShows: appearances.length,
    asMember: appearances.filter((row) => row.role === "member").length,
    asGuest: appearances.filter((row) => row.role === "guest").length,
    first: labels.get(appearances[0]?.showId ?? -1) ?? null,
    last: labels.get(appearances.at(-1)?.showId ?? -1) ?? null,
    shows: { rows: shown.flatMap(rowFor), page: current, pages },
    sang: buildSang(sungRows, counted),
    credits: buildCredits(creditRows),
    notes,
    writtenAbout: buildWrittenAbout(aboutRows),
    mentionedIn: buildMentions(mentionRows),
    links: buildLinks(linkRows),
    updatedAt: person.updatedAt,
  };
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
