import type { PrismaClient } from "@/generated/prisma/client";
import type { BandGroup } from "@/lib/band-group";
import { cardMarkedSegments, listedShowIds } from "@/lib/data/counting";
import { showIndex } from "@/lib/data/order";
import { countSongs, type SongRow } from "@/lib/data/setlist/numbers";
import { publicBands } from "@/lib/data/shows/public-list-find";
import { groupOfShow, showsWithRecording, showsWithSetlist } from "@/lib/data/shows/public-list";
import { visibleWhere } from "@/lib/data/visibility";
import { getPrisma } from "@/lib/db";
import { TAPES_VIEWS, tapeViewsOf, type TapesSection, type TapesView } from "@/lib/shows/tapes-wanted";
import { getShowLines } from "./cards";
import { publicRecordingsOfShows } from "./recording-links";
import { showRowOf } from "./show-list";
import type { ShowRow } from "./show-list-types";
import type { PublicRecording } from "./show-types";

/** One row of "Hunter on tape": the show's slim row, its band group, its song count, its public note and, in the Recordings view, its recordings. */
export interface TapeWantedRow extends ShowRow {
  /** The show's year; null when not known. The page groups its rows by it. */
  year: number | null;
  group: BandGroup;
  /** The show has a setlist (`hasSetlist`, `showsWithSetlist`). */
  hasSetlist: boolean;
  /** The songs of the show's public setlist (`countSongs`), whatever the show type; 0 when the show has no setlist or has a recording. */
  songs: number;
  /** The curator's public note, Markdown; null when none. */
  note: string | null;
  /** The row's section in its view (HSA-646): "known" for "Tapes we know exist", "list" for the shows by year. */
  section: TapesSection;
  /** The show's public recordings (`publicRecordingsOfShows`); empty outside the Recordings view. */
  recordings: PublicRecording[];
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

/**
 * The songs of each show's public setlist, whatever the show type (HSA-627 review): a studio
 * session or a radio show lists its songs too, though they count in no stat. Not the counted-play
 * rule, which leaves out a show whose type does not count. A song known only from memory counts
 * too (plan log, 2026-12-29). The segments are those a show card marks, with their marks
 * (`cardMarkedSegments`); `countSongs` numbers those marked "played". Three queries, whatever the
 * number of shows.
 */
export async function tapeSongCounts(db: PrismaClient, showIds: number[]): Promise<Map<number, number>> {
  const [segments, publicWorks] = await Promise.all([cardMarkedSegments(db, showIds), publicWorkIds(db)]);
  const rowsOf = new Map<number, SongRow[]>();
  for (const segment of segments) {
    const workId = segment.workId !== null && publicWorks.has(segment.workId) ? segment.workId : null;
    const row: SongRow = { id: segment.id, workId, workTitle: null, counting: segment.mark };
    const rows = rowsOf.get(segment.showId);
    if (rows) rows.push(row);
    else rowsOf.set(segment.showId, [row]);
  }
  return new Map([...rowsOf].map(([showId, rows]) => [showId, countSongs([{ segments: rows }]).songs]));
}

/** One view of the tapes page: its rows, and the number of shows each of the three views holds (the tabs' counts). */
export interface TapesWantedPage {
  view: TapesView;
  /** The rows of the view, in the show order; in the setlist view, both sections. */
  rows: TapeWantedRow[];
  counts: Record<TapesView, number>;
}

/**
 * The views of every listed public show with a page (`tapeViewsOf`), and the size of each view.
 * A fixed number of queries, whatever the number of shows: the show index, the listed shows, the
 * recordings, the setlists, the choices and the bands, then the song counts of the shows that may
 * be wanted. The page's tabs and the counts on other pages (`readTapesCounts`) both read this.
 */
async function readTapeViews(db: PrismaClient) {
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
  const viewsOf = new Map(
    candidates.map((show) => [
      show.id,
      tapeViewsOf({ choice: choiceOf(show.id), tapeKnown: wants.get(show.id)?.tapeKnown ?? false, hasSongs: (songs.get(show.id) ?? 0) > 0, hasRecording: recorded.has(show.id) }),
    ]),
  );
  const counts = Object.fromEntries(TAPES_VIEWS.map((one) => [one, candidates.filter((show) => viewsOf.get(show.id)!.some((held) => held.view === one)).length])) as Record<TapesView, number>;
  return { candidates, viewsOf, counts, recorded, withSetlist, songs, wants, bandList };
}

/** The numbers of "Hunter on tape" that the home page and the Explore page show (HSA-667). */
export interface TapesCounts {
  /** The shows with a public recording: the Recordings tab's count. */
  withRecording: number;
  /** The shows the page lists with no public recording, in the setlist view or the last view. Each show counts once. */
  withoutRecording: number;
}

/** The counts of the tapes page, from the same read as its tabs (`readTapeViews`). */
export async function readTapesCounts(db: PrismaClient = getPrisma()): Promise<TapesCounts> {
  const { candidates, viewsOf, counts, recorded } = await readTapeViews(db);
  const withoutRecording = candidates.filter((show) => !recorded.has(show.id) && viewsOf.get(show.id)!.length > 0).length;
  return { withRecording: counts.recordings, withoutRecording };
}

/**
 * "Hunter on tape" (HSA-666): the listed public shows with a page that one view holds
 * (`tapeViewsOf`), in the show order, each with its row and its section, and the size of every
 * view. A fixed number of queries, whatever the number of shows: the views (`readTapeViews`), then
 * the rows of the view, and in the Recordings view the recordings and their links.
 */
export async function readTapesWanted(view: TapesView, db: PrismaClient = getPrisma()): Promise<TapesWantedPage> {
  const { candidates, viewsOf, counts, withSetlist, songs, wants, bandList } = await readTapeViews(db);
  const sectionOf = new Map(candidates.flatMap((show) => {
    const held = viewsOf.get(show.id)!.find((one) => one.view === view);
    return held ? [[show.id, held.section] as const] : [];
  }));
  const shows = candidates.filter((show) => sectionOf.has(show.id));
  const ids = shows.map((show) => show.id);
  const [lines, recordings] = await Promise.all([
    getShowLines(ids.map((showId) => ({ showId })), db),
    view === "recordings" ? publicRecordingsOfShows(db, ids) : new Map<number, PublicRecording[]>(),
  ]);
  const bands = new Map(bandList.map((band) => [band.id, band]));
  const byId = new Map(shows.map((show) => [show.id, show]));
  const rows = lines.map((line) => ({
    ...showRowOf(line),
    year: byId.get(line.id)!.dateYear,
    group: groupOfShow(byId.get(line.id)!, bands),
    hasSetlist: withSetlist.has(line.id),
    songs: songs.get(line.id) ?? 0,
    note: wants.get(line.id)?.note ?? null,
    section: sectionOf.get(line.id)!,
    recordings: recordings.get(line.id) ?? [],
  }));
  return { view, rows, counts };
}

/** The rows of one view (`readTapesWanted`). */
export async function listTapesWanted(view: TapesView, db: PrismaClient = getPrisma()): Promise<TapeWantedRow[]> {
  return (await readTapesWanted(view, db)).rows;
}
