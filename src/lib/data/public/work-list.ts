import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { holdsName } from "@/lib/data/search/fold";
import type { SongListQuery } from "@/lib/validation/song-list";
import { songsByTitle } from "@/lib/works/song-list";
import { visibleWhere } from "@/lib/data/visibility";
import { listTitles, showLabelOf, writerKind } from "@/lib/data/labels";
import { allHeardSummaries, allWorkSummaries, worksAtUncountedShows } from "@/lib/data/counting";
import { singersByWork } from "@/lib/data/membership";
import { filterShows } from "@/lib/data/shows/public-list";
import { findWho } from "@/lib/data/shows/public-list-find";
import { isHunterKey } from "@/lib/people/hunter";
import { loadShowLabels } from "./work-plays";
import type { PublicSongList, PublicSongRow } from "./work-types";

/**
 * The song list: every public work of a kind that counts as a song by default (song,
 * instrumental; item 94) that Hunter performed, with the times played, the first and the last show
 * from the counting module (`allWorkSummaries`). A song with no counted play is listed too when it
 * was only heard (a fragment, a quote: `allHeardSummaries`), with how it was heard and its first and
 * last show where heard (HSA-581), or when it was played at a studio session (`worksAtUncountedShows`):
 * it shows no plays, so a search finds it. A fixed number of queries, whatever the number of works.
 *
 * Three filters, each on a module's answer: who wrote it (the credits, `writerKind`), who sang it
 * (`singersByWork` of the membership module) and who performed it or played on it (the shows of
 * the show list's band and lineup filter, `filterShows`). A typed name finds public people and
 * bands by the one name rule of the search module (`findWho`).
 *
 * The search matches the title and the other names switched on to show, folded (no case, accents
 * or punctuation). It never matches a match spelling here, so a result never reveals one. The page
 * reads the list with no search and no writer filter: the browser applies them, on each row's
 * `otherNames` and `wrote` (HSA-443). The list is a few hundred works, in title order, with no pages.
 */
export async function listPublicSongs(query: SongListQuery, db: PrismaClient = getPrisma()): Promise<PublicSongList> {
  const [works, stats, heardStats, studioOnly, singers, sangFound, withFound] = await Promise.all([
    db.work.findMany({
      // Every public work, of any kind: a title is shared with any other public work.
      where: visibleWhere("work"),
      select: {
        id: true,
        title: true,
        slug: true,
        shownOtherNames: true,
        traditional: true,
        workKind: { select: { tickedByDefault: true, name: true } },
        credits: {
          where: { ...visibleWhere("credit"), person: visibleWhere("person"), passageId: null, versionId: null },
          orderBy: [{ position: "asc" }, { id: "asc" }],
          select: { kind: true, role: { select: { name: true } }, person: { select: { name: true, lastName: true, key: true } } },
        },
      },
    }),
    allWorkSummaries(db),
    allHeardSummaries(db),
    worksAtUncountedShows(db),
    query.sang ? singersByWork(db) : null,
    query.sang ? findWho(db, query.sang) : null,
    query.with ? findWho(db, query.with) : null,
  ]);
  const withShows = withFound
    ? new Set((await filterShows(db, { all: false, date: null, onDay: null, placeIds: null, workIds: null, bands: null, who: { bandIds: withFound.bands.map((band) => band.id), personIds: withFound.people.map((person) => person.id) } })).shows.map((show) => show.id))
    : null;
  const sangIds = new Set(sangFound?.people.map((person) => person.id));
  const withCredits = works.map((work) => ({
    ...work,
    kind: work.workKind.name,
    credits: work.credits.map((credit) => ({ role: credit.role.name, kind: credit.kind, name: credit.person.name, lastName: credit.person.lastName, isHunter: isHunterKey(credit.person.key) })),
  }));
  const titles = listTitles(withCredits);
  // A song with a counted play reads its plays; one with none reads where it was only heard (HSA-581).
  const spanOf = (workId: number) => stats.get(workId) ?? heardStats.get(workId);
  const matching = withCredits.filter((work) => {
    const span = spanOf(work.id);
    // A song only heard or played only at a studio session is listed with no plays: a search finds it, no count holds it.
    if ((!span && !studioOnly.has(work.id)) || !work.workKind.tickedByDefault || !holdsName([work.title, ...work.shownOtherNames], query.q)) return false;
    if (query.wrote && writerKind(work) !== query.wrote) return false;
    if (singers && ![...(singers.get(work.id) ?? [])].some((id) => sangIds.has(id))) return false;
    return !withShows || (span?.showIds ?? []).some((id) => withShows.has(id));
  });
  const showIds = [...new Set(matching.flatMap((work) => {
    const span = spanOf(work.id);
    return span ? [span.first, span.last] : [];
  }))];
  const shows = await loadShowLabels(db, showIds);
  const labels = new Map(shows.map((row) => [row.id, showLabelOf(row)]));
  const rows: PublicSongRow[] = matching.map((work) => {
    const played = stats.get(work.id);
    const span = spanOf(work.id);
    return {
      id: work.id,
      title: titles.get(work.id) ?? work.title,
      slug: work.slug,
      plays: played?.timesPlayed ?? 0,
      first: span ? (labels.get(span.first) ?? null) : null,
      last: span ? (labels.get(span.last) ?? null) : null,
      firstPosition: span?.firstPosition ?? null,
      lastPosition: span?.lastPosition ?? null,
      wrote: writerKind(work),
      otherNames: work.shownOtherNames,
      heardOnly: played ? [] : (heardStats.get(work.id)?.kinds ?? []),
    };
  });
  return songsByTitle(rows);
}
