import { cache } from "react";
import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { neighboursOf } from "@/lib/works/neighbours";
import { showBandTheme } from "@/lib/band-theme";
import { workPlaysAndSummary, type WorkPlay } from "@/lib/data/counting";
import { getTimelineCards, readShowDates, type ShowDateRow } from "@/lib/data/cards";
import { bandOfSet, setLabelOf } from "@/lib/data/labels";
import { groupOfBand, showFlagsOf, spokenWordShows } from "@/lib/data/shows/public-list";
import { showTypeKind, showTypeNote } from "@/lib/data/wording";
import { bandViewOf } from "@/lib/bands/band-views";
import type { SearchParams } from "@/lib/lists/query";
import { entrySize } from "@/lib/records/entry-size";
import { songBar } from "@/lib/shows/record-bars";
import type { ShowFlags } from "@/lib/shows/show-filters";
import { spanOf } from "./chosen-shows";
import { recordFilters } from "./record-shows";
import { loadShowSegments, type ShowSegmentRow } from "./work-plays";
import type { PublicPerformance, PublicPerformanceRow, PublicPerformances, PublicSongPerformances, SongPageList } from "./work-types";

/** A row's kind in words: a row at a show whose type does not count is named by that type ("studio session", item 189). */
const rowKind = (play: WorkPlay): string => (play.kind === "uncounted show" ? (play.showType ?? "show").toLowerCase() : play.kind);

/**
 * The rows of a song's page in short, in the show order: each show and how the song was played
 * there, and how many count. For the search page, which draws the shows as cards. No date or place is read.
 */
export async function getPublicWorkRows(workId: number, db: PrismaClient = getPrisma()): Promise<{ total: number; rows: { showId: number; kind: string }[] }> {
  const { plays, summary } = await workPlaysAndSummary(db, workId);
  return { total: summary.timesPlayed, rows: plays.map((play) => ({ showId: play.showId, kind: rowKind(play) })) };
}

/** A song's performances, with the shows of its rows as the one read of them gave them. */
interface SongRead {
  plays: PublicPerformances;
  shows: Map<number, ShowDateRow>;
}

/**
 * Every time the work was played, by the counting module (`workPlaysAndSummary`, one read; a work
 * of any kind counts its own readings): one row for each show, in the show order, with the gap
 * since the counted play before and the mark (only, first, final). The instances that do not count
 * (a fragment, an aborted start, a quote, a tease, a soundcheck) are in the list, each marked by its
 * kind, with no gap and no effect on the gap of the next counted play. A fixed number of queries,
 * whatever the number of shows, and none of the shows' setlists.
 */
async function readSong(workId: number, db: PrismaClient): Promise<SongRead> {
  const { plays, summary } = await workPlaysAndSummary(db, workId);
  const shows = await readShowDates(plays.map((play) => play.showId), db);
  // The plays come in the show order.
  const rows = plays.flatMap((play): PublicPerformanceRow[] => {
    const show = shows.get(play.showId);
    if (!show) return [];
    const uncounted = play.kind === "uncounted show";
    return [
      {
        show: show.label,
        segmentId: play.segmentId,
        gap: play.gap,
        kind: rowKind(play),
        showKind: uncounted && play.showType ? showTypeNote(play.showType) : null,
        mark: play.mark,
        showBand: showBandTheme(show.band),
      },
    ];
  });
  const played = rows.filter((row) => row.kind === "played");
  const longest = summary.longestGap;
  const [from, show] = longest ? [shows.get(longest.fromShowId)?.label, shows.get(longest.showId)?.label] : [];
  return {
    plays: {
      total: played.length,
      first: played[0]?.show ?? null,
      last: played.at(-1)?.show ?? null,
      longestGap: longest && from && show ? { gap: longest.gap, from, show } : null,
      rows,
    },
    shows,
  };
}

const songOnce = cache(readSong);

/** Every time the work was played, read once per request: `generateMetadata` and the page share the one read. */
export async function getPublicWorkPerformances(workId: number, db: PrismaClient = getPrisma()): Promise<PublicPerformances> {
  return (await songOnce(workId, db)).plays;
}

/** The set's name and band of a row's segment: the set's own public band, else the show's (`bandOfSet`). */
function setFacts(segment: ShowSegmentRow | undefined, showBand: ShowDateRow["band"] | undefined): Pick<PublicPerformance, "band" | "set"> {
  const band = bandOfSet(segment?.set.band, showBand);
  return { band: band && { name: band.name, slug: band.slug }, set: segment ? setLabelOf(segment.set.setType) : null };
}

/**
 * The rows with their place in the setlist: the set, its band, and the songs before and after. It
 * reads every segment of their shows, so only what draws these asks for them.
 */
async function withSetlistPlace(workId: number, { plays, shows }: SongRead, db: PrismaClient): Promise<PublicPerformance[]> {
  if (plays.rows.length === 0) return [];
  const segments = await loadShowSegments(db, plays.rows.map((row) => row.show.id));
  const segmentById = new Map(segments.map((segment) => [segment.id, segment]));
  const sides = neighboursOf(segments, plays.rows.map((row) => ({ showId: row.show.id, segmentId: row.segmentId, workId })));
  return plays.rows.map((row) => ({
    ...row,
    before: sides.get(row.segmentId)?.before ?? null,
    after: sides.get(row.segmentId)?.after ?? null,
    ...setFacts(segmentById.get(row.segmentId), shows.get(row.show.id)?.band),
  }));
}

/** The performances, each with its place in the setlist: the Markdown copy names each row's set. */
export async function getPublicWorkPerformancesInFull(workId: number, db: PrismaClient = getPrisma()): Promise<PublicPerformances<PublicPerformance>> {
  const read = await songOnce(workId, db);
  return { ...read.plays, rows: await withSetlistPlace(workId, read, db) };
}

/**
 * The facts the filter row and the key facts read of the page's shows (`flagsOfShowIds` gives the
 * same), from the read of the shows and one query. Each show has a public segment in a public set,
 * the song's own row, so each has a setlist.
 */
async function flagsOf(shows: readonly ShowDateRow[], db: PrismaClient): Promise<ShowFlags[]> {
  const spoken = await spokenWordShows(db, shows.map((show) => show.date.id));
  return shows.map(({ date, band, showType }) =>
    showFlagsOf({ id: date.id, ...date.date }, { group: groupOfBand(band), kind: showTypeKind(showType), spoken: spoken.has(date.id), rec: date.hasRecording, setlist: true }),
  );
}

/** What the page lists (`SongPageList`): the setlists are read only for a page that draws them. */
async function listOf(workId: number, read: SongRead, setlists: boolean, db: PrismaClient): Promise<SongPageList> {
  const size = entrySize(read.plays.rows.length);
  if (size === "none") return { kind: "none" };
  if (size === "one") return { kind: "one", row: (await withSetlistPlace(workId, read, db))[0] };
  const shows = read.plays.rows.flatMap((row) => read.shows.get(row.show.id) ?? []);
  const ids = shows.map((show) => show.date.id);
  const [flags, cards] = await Promise.all([flagsOf(shows, db), setlists ? getTimelineCards(ids, db) : null]);
  const facts = { flags, span: spanOf(flags) };
  return cards ? { kind: "setlists", shows: { rows: cards, ...facts } } : { kind: "dates", shows: { rows: shows.map((show) => ({ ...show.date, listed: true })), ...facts } };
}

/**
 * Everything a song page reads of the song's performances, for its size, tab and filters: the page
 * and the speed check both call this, so the check sees the reads of the same tab. A page with many
 * rows has the tabs and the filter row; one with a few always lists their setlists.
 */
export async function getPublicSongPerformances(work: { id: number; slug: string | null }, params: SearchParams, db: PrismaClient = getPrisma()): Promise<PublicSongPerformances> {
  const read = await songOnce(work.id, db);
  const rows = read.plays.rows.length;
  const tab = entrySize(rows) === "many" && work.slug !== null ? bandViewOf(params) : null;
  const [list, filters] = await Promise.all([
    listOf(work.id, read, tab !== "dates", db),
    work.slug ? recordFilters(songBar({ slug: work.slug, rows }, tab ?? "dates"), params, db) : null,
  ]);
  return { plays: read.plays, tab, list, filters };
}
