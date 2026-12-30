import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { holdsName } from "@/lib/data/search/fold";
import type { SongListQuery } from "@/lib/validation/song-list";
import { songsByTitle } from "@/lib/works/song-list";
import { personPageWhere, visibleWhere } from "@/lib/data/visibility";
import { listTitles, showLabelOf, writerKind } from "@/lib/data/labels";
import { allHeardSummaries, allWorkSummaries, heardWithin, performedShowsByWork, playsWithin } from "@/lib/data/counting";
import { sangAt, singersByWork } from "@/lib/data/membership";
import { filterShows, showsByWho } from "@/lib/data/shows/public-list";
import { HUNTER_KEY, isHunterKey } from "@/lib/people/hunter";
import { sortByName } from "@/lib/order/names";
import { loadShowLabels } from "./work-plays";
import type { PublicSongList, PublicSongRow, SongListName } from "./work-types";

/**
 * The song list: every public work of a kind that counts as a song by default (song,
 * instrumental; item 94) that Hunter performed, with the times played, the first and the last show
 * from the counting module (`allWorkSummaries`). A song with no counted play is listed too when it
 * was only heard (a fragment, a quote) or played at a show that does not count (a studio session):
 * `allHeardSummaries` gives how, and the first and last such show (HSA-581). It shows no plays, so a
 * search finds it and no count holds it. A fixed number of queries, whatever the number of works.
 *
 * Three filters, each on a module's answer: who wrote it (the credits, `writerKind`), who sang it
 * (`singersByWork` of the membership module) and who performed it or played on it (the shows of
 * the show list's band and lineup filter, `filterShows`). The last two pick one record from a list
 * of names (`songListNames`; user, 2026-12-23): the address holds its slug, and a value that is not
 * in the list is no filter.
 *
 * With a name picked, a row's numbers follow the pick (user, 2026-12-29): the plays, the first and
 * the last show are those where the person sang the song (`sangAt`, so a person's page gives the
 * same count), those with that band or person, or with both picks those that pass both. A song
 * with no counted play among them reads as a song only heard, at those shows.
 *
 * The search matches the title and the other names switched on to show, folded (no case, accents
 * or punctuation). It never matches a match spelling here, so a result never reveals one. The page
 * reads the list with no search and no writer filter: the browser applies them, on each row's
 * `otherNames` and `wrote` (HSA-443). The list is a few hundred works, in title order, with no pages.
 */
export async function listPublicSongs(query: SongListQuery, db: PrismaClient = getPrisma()): Promise<PublicSongList> {
  const [works, stats, heardStats, performed, singers, people] = await Promise.all([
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
    performedShowsByWork(db),
    singersByWork(db),
    pagePeople(db),
  ]);
  const withCredits = works.map((work) => ({
    ...work,
    kind: work.workKind.name,
    credits: work.credits.map((credit) => ({ role: credit.role.name, kind: credit.kind, name: credit.person.name, lastName: credit.person.lastName, isHunter: isHunterKey(credit.person.key) })),
  }));
  const titles = listTitles(withCredits);
  // The shows where a listed song was performed, a studio session or a fragment too: a name of "Played with" must have one of them (HSA-650).
  const showsOfWork = (workId: number) => [...(performed.get(workId) ?? []), ...((stats.get(workId) ?? heardStats.get(workId))?.showIds ?? [])];
  const songShows = new Set(withCredits.flatMap((work) => (work.workKind.tickedByDefault ? showsOfWork(work.id) : [])));
  const picks = songListNames(singers, people, await showsByWho(db, people.filter((person) => person.played).map((person) => person.id)), songShows);
  const sang = picks.sang.find((name) => name.value === query.sang);
  const withPick = picks.with.find((name) => name.value === query.with);
  const withShows = withPick
    ? new Set((await filterShows(db, { all: false, date: null, onDay: null, placeIds: null, workIds: null, bands: null, who: { bandIds: withPick.bandId ? [withPick.bandId] : [], personIds: withPick.personId ? [withPick.personId] : [] } })).shows.map((show) => show.id))
    : null;
  const sangShows = sang ? new Map((await sangAt(db, { id: sang.personId, key: sang.key })).map((row) => [row.workId, new Set(row.showIds)])) : null;
  const inPick = (shows: Iterable<number>) => new Set([...shows].filter((id) => !withShows || withShows.has(id)));
  // The counted plays that pass the picks: every play with no pick.
  const playedOf = (workId: number) => {
    const all = stats.get(workId);
    if (!all || (!sangShows && !withShows)) return all;
    return playsWithin(all, inPick(sangShows ? (sangShows.get(workId) ?? []) : all.showIds)) ?? undefined;
  };
  // Where the song was only heard, for a song with no counted play that passes the picks (HSA-581).
  const heardOf = (workId: number) => {
    const all = heardStats.get(workId);
    if (!all || (!sang && !withShows)) return all;
    return heardWithin(all, inPick(sang ? (singers.get(workId)?.get(sang.personId) ?? []) : showsOfWork(workId))) ?? undefined;
  };
  const found = new Map(works.map((work) => {
    const played = playedOf(work.id);
    return [work.id, { played, heard: played ? undefined : heardOf(work.id) }];
  }));
  const spanOf = (workId: number) => found.get(workId)?.played ?? found.get(workId)?.heard;
  const matching = withCredits.filter((work) => {
    const span = spanOf(work.id);
    // A song only heard or played only at a studio session is listed with no plays: a search finds it, no count holds it.
    if (!span || !work.workKind.tickedByDefault || !holdsName([work.title, ...work.shownOtherNames], query.q)) return false;
    return !query.wrote || writerKind(work) === query.wrote;
  });
  const showIds = [...new Set(matching.flatMap((work) => {
    const span = spanOf(work.id);
    return span ? [span.first, span.last] : [];
  }))];
  const shows = await loadShowLabels(db, showIds);
  const labels = new Map(shows.map((row) => [row.id, showLabelOf(row)]));
  const rows: PublicSongRow[] = matching.map((work) => {
    const played = found.get(work.id)?.played;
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
      heardOnly: found.get(work.id)?.heard?.kinds ?? [],
    };
  });
  const shown = ({ value, label, group }: SongListName): SongListName => ({ value, label, group });
  return songsByTitle(rows, { sang: picks.sang.map(shown), with: picks.with.map(shown) });
}

/** A person with a page (`personPageWhere`), for a list of names. */
interface PagePerson {
  id: number;
  name: string;
  slug: string | null;
  key: string;
  played: boolean;
}

/** Every person with a page, and whether a public lineup entry names the person. One query. */
async function pagePeople(db: PrismaClient): Promise<PagePerson[]> {
  const rows = await db.person.findMany({ where: personPageWhere(), select: { id: true, name: true, slug: true, key: true, _count: { select: { lineup: { where: visibleWhere("lineupEntry") } } } } });
  return rows.map(({ _count, ...person }) => ({ ...person, played: _count.lineup > 0 }));
}

/**
 * The names the song list's two pills pick from. "Sung by": each person with a page who sang a
 * song, by the filter's own rule (`singersByWork`). "Played with": the bands, then the people of a
 * lineup, with a show where a listed song was played or heard (`showsByWho`); Hunter is left out,
 * since every show is his. So every name finds a song. Only public records with a slug: the list
 * is sent with the page.
 */
function songListNames(singers: Awaited<ReturnType<typeof singersByWork>>, people: readonly PagePerson[], who: Awaited<ReturnType<typeof showsByWho>>, songShows: ReadonlySet<number>) {
  const onSongShow = (shows: ReadonlySet<number> | undefined) => [...(shows ?? [])].some((id) => songShows.has(id));
  const bands = who.bandList.filter((band) => onSongShow(who.bands.get(band.id)));
  const sangIds = new Set([...singers.values()].flatMap((ofWork) => [...ofWork.keys()]));
  const named = sortByName(people.filter((person) => person.slug !== null), (person) => person.name);
  return {
    sang: named.filter((person) => sangIds.has(person.id)).map((person) => ({ value: person.slug ?? "", label: person.name, personId: person.id, key: person.key })),
    with: [
      ...bands.filter((band) => band.slug !== null).map((band) => ({ value: `band:${band.slug}`, label: band.displayName ?? band.name, group: "Bands", bandId: band.id, personId: 0 })),
      ...named.filter((person) => person.key !== HUNTER_KEY && onSongShow(who.people.get(person.id))).map((person) => ({ value: `person:${person.slug}`, label: person.name, group: "People", bandId: 0, personId: person.id })),
    ],
  };
}
