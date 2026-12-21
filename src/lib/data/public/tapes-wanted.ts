import type { PrismaClient } from "@/generated/prisma/client";
import type { BandGroup } from "@/lib/band-group";
import { cardMarkedSegments, listedShowIds } from "@/lib/data/counting";
import { showIndex } from "@/lib/data/order";
import { countSongs, type SongRow } from "@/lib/data/setlist/numbers";
import { publicBands } from "@/lib/data/shows/public-list-find";
import { groupOfShow, showsWithRecording, showsWithSetlist } from "@/lib/data/shows/public-list";
import { visibleWhere } from "@/lib/data/visibility";
import { getPrisma } from "@/lib/db";
import { isTapeWanted, type TapesList } from "@/lib/shows/tapes-wanted";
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
}

/** The stored choice and public note of each show that has a row. Never the private reason. One query. */
async function tapeWants(db: PrismaClient): Promise<Map<number, { choice: "AUTOMATIC" | "ALWAYS" | "NEVER"; note: string | null }>> {
  const rows = await db.showTapeWant.findMany({ select: { showId: true, choice: true, note: true } });
  return new Map(rows.map((row) => [row.showId, { choice: row.choice, note: row.note }]));
}

/** The IDs of every public work: a song is keyed by its work only when the work is public (`numberSongs`). One query. */
async function publicWorkIds(db: PrismaClient): Promise<Set<number>> {
  return new Set((await db.work.findMany({ where: visibleWhere("work"), select: { id: true } })).map((work) => work.id));
}

/**
 * The songs of each show's public setlist, whatever the show type (HSA-627 review): a studio
 * session or a radio show lists its songs too, though they count in no stat. Not the counted-play
 * rule, which leaves out a show whose type does not count. The segments are those a show card
 * marks, with their marks (`cardMarkedSegments`); `countSongs` numbers those marked "played".
 * Two queries, whatever the number of shows.
 */
async function songCounts(db: PrismaClient, showIds: number[], publicWorks: Set<number>): Promise<Map<number, number>> {
  const rowsOf = new Map<number, SongRow[]>();
  for (const segment of await cardMarkedSegments(db, showIds)) {
    const workId = segment.workId !== null && publicWorks.has(segment.workId) ? segment.workId : null;
    const row: SongRow = { id: segment.id, workId, workTitle: null, counting: segment.mark };
    const rows = rowsOf.get(segment.showId);
    if (rows) rows.push(row);
    else rowsOf.set(segment.showId, [row]);
  }
  return new Map([...rowsOf].map(([showId, rows]) => [showId, countSongs([{ segments: rows }]).songs]));
}

/** The tapes page's list (HSA-627): its rows, and the number of shows on each of the two lists. */
export interface TapesWantedPage {
  rows: TapeWantedRow[];
  counts: Record<TapesList, number>;
}

/**
 * "Tapes we're looking for" (HSA-626): the listed public shows with a page that the list holds
 * (`isTapeWanted`), in the show order, each with its row, and the size of both lists (the page's
 * toggle names the other list's count). The setlist list is the default; the dated list adds the
 * shows with a year. A fixed number of queries, whatever the number of shows: the show index, the
 * listed shows, the recordings, the setlists, the choices, the bands and the public works, then
 * the rows and the song counts of the shows on the list.
 */
export async function readTapesWanted(list: TapesList, db: PrismaClient = getPrisma()): Promise<TapesWantedPage> {
  const [index, listed, recorded, withSetlist, wants, bandList, publicWorks] = await Promise.all([
    showIndex(db),
    listedShowIds(db).then((ids) => new Set(ids)),
    showsWithRecording(db),
    showsWithSetlist(db),
    tapeWants(db),
    publicBands(db),
    publicWorkIds(db),
  ]);
  const candidates = index.shows.filter((show) => show.hasPage && listed.has(show.id));
  const on = (one: TapesList) =>
    candidates.filter((show) =>
      isTapeWanted(one, {
        choice: wants.get(show.id)?.choice ?? "AUTOMATIC",
        hasSetlist: withSetlist.has(show.id),
        hasRecording: recorded.has(show.id),
        hasYear: show.dateYear !== null,
      }),
    );
  const lists = { setlist: on("setlist"), dated: on("dated") };
  const shows = lists[list];
  const ids = shows.map((show) => show.id);
  const [lines, songs] = await Promise.all([getShowLines(ids.map((showId) => ({ showId })), db), songCounts(db, ids, publicWorks)]);
  const bands = new Map(bandList.map((band) => [band.id, band]));
  const byId = new Map(shows.map((show) => [show.id, show]));
  const rows = lines.map((line) => ({
    ...showRowOf(line),
    year: byId.get(line.id)!.dateYear,
    group: groupOfShow(byId.get(line.id)!, bands),
    hasSetlist: withSetlist.has(line.id),
    songs: songs.get(line.id) ?? 0,
    note: wants.get(line.id)?.note ?? null,
  }));
  return { rows, counts: { setlist: lists.setlist.length, dated: lists.dated.length } };
}

/** The rows of one list (`readTapesWanted`). */
export async function listTapesWanted(list: TapesList, db: PrismaClient = getPrisma()): Promise<TapeWantedRow[]> {
  return (await readTapesWanted(list, db)).rows;
}
