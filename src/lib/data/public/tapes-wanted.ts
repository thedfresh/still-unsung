import type { PrismaClient } from "@/generated/prisma/client";
import type { BandGroup } from "@/lib/band-group";
import { cardMarkedSegments, listedShowIds } from "@/lib/data/counting";
import { showIndex } from "@/lib/data/order";
import { countSongs, type SongRow } from "@/lib/data/setlist/numbers";
import { publicBands } from "@/lib/data/shows/public-list-find";
import { groupOfShow, showsWithRecording, showsWithSetlist } from "@/lib/data/shows/public-list";
import { visibleWhere } from "@/lib/data/visibility";
import { getPrisma } from "@/lib/db";
import { isFromMemory } from "@/lib/shows/setlist-line";
import { tapeSectionOf, type TapesList, type TapesSection } from "@/lib/shows/tapes-wanted";
import { getShowLines } from "./cards";
import { showRowOf } from "./show-list";
import type { ShowRow } from "./show-list-types";

/** One row of "Tapes we're looking for": the show's slim row, its band group, its song count and its public note. */
export interface TapeWantedRow extends ShowRow {
  /** The show's year; null when not known. The page groups its rows by it. */
  year: number | null;
  group: BandGroup;
  /** The show has a setlist (`hasSetlist`, `showsWithSetlist`). */
  hasSetlist: boolean;
  /** The songs of the show's public setlist (`countSongs`), whatever the show type; 0 when the show has no setlist. */
  songs: number;
  /** The curator's public note, Markdown; null when none. */
  note: string | null;
  /** The page's section of the row (HSA-646): "known" for "Tapes we know exist", "list" for the list below it. */
  section: TapesSection;
}

/** The stored choice, mark and public note of each show that has a row. Never the private reason. One query. */
async function tapeWants(db: PrismaClient): Promise<Map<number, { choice: "AUTOMATIC" | "ALWAYS" | "NEVER"; tapeKnown: boolean; note: string | null }>> {
  const rows = await db.showTapeWant.findMany({ select: { showId: true, choice: true, tapeKnown: true, note: true } });
  return new Map(rows.map((row) => [row.showId, { choice: row.choice, tapeKnown: row.tapeKnown, note: row.note }]));
}

/** The IDs of every public work: a song is keyed by its work only when the work is public (`numberSongs`). One query. */
async function publicWorkIds(db: PrismaClient): Promise<Set<number>> {
  return new Set((await db.work.findMany({ where: visibleWhere("work"), select: { id: true } })).map((work) => work.id));
}

/** What the tapes page reads of a show's setlist. */
export interface TapeSongs {
  songs: number;
  /** Every song is known only from someone's memory (`isFromMemory`, item 202). False with no song. */
  allFromMemory: boolean;
}

/**
 * The songs of each show's public setlist, whatever the show type (HSA-627 review): a studio
 * session or a radio show lists its songs too, though they count in no stat. Not the counted-play
 * rule, which leaves out a show whose type does not count. The segments are those a show card
 * marks, with their marks (`cardMarkedSegments`); `countSongs` numbers those marked "played".
 * Three queries, whatever the number of shows.
 */
export async function tapeSongCounts(db: PrismaClient, showIds: number[]): Promise<Map<number, TapeSongs>> {
  const [segments, publicWorks] = await Promise.all([cardMarkedSegments(db, showIds), publicWorkIds(db)]);
  const rowsOf = new Map<number, SongRow[]>();
  const sure = new Set<number>();
  for (const segment of segments) {
    const workId = segment.workId !== null && publicWorks.has(segment.workId) ? segment.workId : null;
    const row: SongRow = { id: segment.id, workId, workTitle: null, counting: segment.mark };
    if (segment.mark === "played" && !isFromMemory(segment)) sure.add(segment.showId);
    const rows = rowsOf.get(segment.showId);
    if (rows) rows.push(row);
    else rowsOf.set(segment.showId, [row]);
  }
  return new Map([...rowsOf].map(([showId, rows]) => {
    const { songs } = countSongs([{ segments: rows }]);
    return [showId, { songs, allFromMemory: songs > 0 && !sure.has(showId) }];
  }));
}

/** The tapes page's list (HSA-627): its rows, and the number of shows below "Tapes we know exist" on each of the two lists. */
export interface TapesWantedPage {
  /** The rows of both sections, in the show order; the top section's rows are the same in both lists. */
  rows: TapeWantedRow[];
  /** The shows of each list's lower section: the count line and the toggle name these (HSA-646). */
  counts: Record<TapesList, number>;
}

/**
 * "Tapes we're looking for" (HSA-626): the listed public shows with a page that the list holds
 * (`tapeSectionOf`), in the show order, each with its row and its section, and the size of both
 * lists below the top section (the page's toggle names the other list's count). The setlist list is the default; the dated list adds the
 * shows with a year. A fixed number of queries, whatever the number of shows: the show index, the
 * listed shows, the recordings, the setlists, the choices and the bands, then
 * the song counts of the shows that may be listed, then the rows of the list.
 */
export async function readTapesWanted(list: TapesList, db: PrismaClient = getPrisma()): Promise<TapesWantedPage> {
  const [index, listed, recorded, withSetlist, wants, bandList] = await Promise.all([
    showIndex(db),
    listedShowIds(db).then((ids) => new Set(ids)),
    showsWithRecording(db),
    showsWithSetlist(db),
    tapeWants(db),
    publicBands(db),
  ]);
  const candidates = index.shows.filter((show) => show.hasPage && listed.has(show.id));
  const choiceOf = (id: number) => wants.get(id)?.choice ?? "AUTOMATIC";
  // Only a show with a setlist can have songs, and a show with a recording needs its count only when it is always listed.
  const songs = await tapeSongCounts(db, candidates.filter((show) => withSetlist.has(show.id) && (!recorded.has(show.id) || choiceOf(show.id) === "ALWAYS")).map((show) => show.id));
  const sectionIn = (one: TapesList, show: (typeof candidates)[number]) =>
    tapeSectionOf(one, {
      choice: choiceOf(show.id),
      tapeKnown: wants.get(show.id)?.tapeKnown ?? false,
      hasSongs: (songs.get(show.id)?.songs ?? 0) > 0,
      allFromMemory: songs.get(show.id)?.allFromMemory ?? false,
      hasRecording: recorded.has(show.id),
      hasYear: show.dateYear !== null,
    });
  const below = (one: TapesList) => candidates.filter((show) => sectionIn(one, show) === "list").length;
  const sectionOf = new Map(candidates.flatMap((show) => {
    const section = sectionIn(list, show);
    return section ? [[show.id, section] as const] : [];
  }));
  const shows = candidates.filter((show) => sectionOf.has(show.id));
  const ids = shows.map((show) => show.id);
  const lines = await getShowLines(ids.map((showId) => ({ showId })), db);
  const bands = new Map(bandList.map((band) => [band.id, band]));
  const byId = new Map(shows.map((show) => [show.id, show]));
  const rows = lines.map((line) => ({
    ...showRowOf(line),
    year: byId.get(line.id)!.dateYear,
    group: groupOfShow(byId.get(line.id)!, bands),
    hasSetlist: withSetlist.has(line.id),
    songs: songs.get(line.id)?.songs ?? 0,
    note: wants.get(line.id)?.note ?? null,
    section: sectionOf.get(line.id)!,
  }));
  return { rows, counts: { setlist: below("setlist"), dated: below("dated") } };
}

/** The rows of one list (`readTapesWanted`). */
export async function listTapesWanted(list: TapesList, db: PrismaClient = getPrisma()): Promise<TapeWantedRow[]> {
  return (await readTapesWanted(list, db)).rows;
}
