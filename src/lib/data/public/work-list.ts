import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { holdsName } from "@/lib/data/search/fold";
import type { SongListQuery } from "@/lib/validation/song-list";
import { songsByTitle } from "@/lib/works/song-list";
import { personPageWhere, visibleWhere } from "@/lib/data/visibility";
import { listTitles, showLabelOf, writerKind } from "@/lib/data/labels";
import { songPerformances, summariesOfSongs } from "@/lib/data/counting";
import { performersOf, type Performers } from "@/lib/data/membership";
import { publicBands, type PublicBand } from "@/lib/data/shows/public-list-find";
import { HUNTER_KEY, isHunterKey } from "@/lib/people/hunter";
import { sortByName } from "@/lib/order/names";
import { loadShowLabels } from "./work-plays";
import type { PublicSongList, PublicSongRow, SongListName } from "./work-types";

/**
 * The song list: every public work of a kind that counts as a song by default (song,
 * instrumental; item 94) that Hunter performed, with the times played, the first and the last show
 * from the counting module (`summariesOfSongs`). A song with no counted play is listed too when it
 * was only heard (a fragment, a quote) or played at a show that does not count (a studio session),
 * with how, and the first and last such show (HSA-581). It shows no plays, so a search finds it and
 * no count holds it. A fixed number of queries, whatever the number of works.
 *
 * Three filters, each on a module's answer: who wrote it (the credits, `writerKind`), who sang it
 * and who played on it (`performersOf` of the membership module). The last two pick one record from
 * a list of names (`songListNames`; user, 2026-12-23): the address holds its slug, and a value that
 * is not in the list is no filter.
 *
 * "Sung by" and "Played with" work song by song, not show by show (user, 2026-12-29): a guest on
 * one song of a show finds that song only. They pick performances, and one performance must pass
 * both. A row's numbers follow the performances that pass, so a singer's count is the one on the
 * person's page (`sangAt`). A song Hunter played alone in a band's set is not the band's. A song with no counted play among them reads as a song only heard.
 *
 * The search matches the title and the other names switched on to show, folded (no case, accents
 * or punctuation). It never matches a match spelling here, so a result never reveals one. The page
 * reads the list with no search and no writer filter: the browser applies them, on each row's
 * `otherNames` and `wrote` (HSA-443). The list is a few hundred works, in title order, with no pages.
 */
export async function listPublicSongs(query: SongListQuery, db: PrismaClient = getPrisma()): Promise<PublicSongList> {
  const [works, performed, people, bands] = await Promise.all([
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
    songPerformances(db).then(async (all) => ({ all, performers: await performersOf(db, all) })),
    pagePeople(db),
    publicBands(db),
  ]);
  const withCredits = works.map((work) => ({
    ...work,
    kind: work.workKind.name,
    credits: work.credits.map((credit) => ({ role: credit.role.name, kind: credit.kind, name: credit.person.name, lastName: credit.person.lastName, isHunter: isHunterKey(credit.person.key) })),
  }));
  const titles = listTitles(withCredits);
  // Only the performances of a listed song: every name of the two pills must find one.
  const songs = new Set(works.flatMap((work) => (work.workKind.tickedByDefault ? [work.id] : [])));
  const performances = performed.all.flatMap((one) => {
    const by = performed.performers.get(one);
    return by && songs.has(one.workId) ? [{ one, by }] : [];
  });
  const picks = songListNames(performances.map(({ by }) => by), people, bands);
  const passes = [picks.sang.find((name) => name.value === query.sang), picks.with.find((name) => name.value === query.with)].flatMap((pick) => (pick ? [pick.passes] : []));
  const summaries = await summariesOfSongs(db, performances.flatMap(({ one, by }) => (passes.every((pass) => pass(by)) ? [one] : [])));
  const matching = withCredits.filter((work) => {
    // A song only heard or played only at a studio session is listed with no plays: a search finds it, no count holds it.
    if (!summaries.has(work.id) || !holdsName([work.title, ...work.shownOtherNames], query.q)) return false;
    return !query.wrote || writerKind(work) === query.wrote;
  });
  const showIds = [...new Set(matching.flatMap((work) => {
    const summary = summaries.get(work.id);
    return summary ? [summary.first, summary.last] : [];
  }))];
  const shows = await loadShowLabels(db, showIds);
  const labels = new Map(shows.map((row) => [row.id, showLabelOf(row)]));
  const rows: PublicSongRow[] = matching.map((work) => {
    const summary = summaries.get(work.id);
    return {
      id: work.id,
      title: titles.get(work.id) ?? work.title,
      slug: work.slug,
      plays: summary?.timesPlayed ?? 0,
      first: summary ? (labels.get(summary.first) ?? null) : null,
      last: summary ? (labels.get(summary.last) ?? null) : null,
      firstPosition: summary?.firstPosition ?? null,
      lastPosition: summary?.lastPosition ?? null,
      wrote: writerKind(work),
      otherNames: work.shownOtherNames,
      heardOnly: summary?.heardKinds ?? [],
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
}

/** Every person with a page. One query. */
function pagePeople(db: PrismaClient): Promise<PagePerson[]> {
  return db.person.findMany({ where: personPageWhere(), select: { id: true, name: true, slug: true, key: true } });
}

/** A name of a pill, and whether a performance passes it. */
interface SongListPick extends SongListName {
  passes: (by: Performers) => boolean;
}

/**
 * The names the song list's two pills pick from, each with its filter. "Sung by": the people with a
 * page who sang a performance. "Played with": the bands, then the people in the lineup; Hunter is
 * left out, since every show is his. The names come from the performances the filter reads, so
 * every name finds a song and no name with a song is missing. Only public records with a slug: the
 * list is sent with the page.
 */
function songListNames(performers: readonly Performers[], people: readonly PagePerson[], bands: readonly PublicBand[]): { sang: SongListPick[]; with: SongListPick[] } {
  const [singers, players, bandIds] = [new Set<number>(), new Set<number>(), new Set<number | null>()];
  for (const by of performers) {
    for (const id of by.singers) singers.add(id);
    for (const id of by.lineup) players.add(id);
    bandIds.add(by.bandId);
  }
  const named = sortByName(people.filter((person) => person.slug !== null), (person) => person.name);
  return {
    sang: named.filter((person) => singers.has(person.id)).map(({ id, slug, name }) => ({ value: slug ?? "", label: name, passes: (by) => by.singers.has(id) })),
    with: [
      ...bands.filter((band) => band.slug !== null && bandIds.has(band.id)).map(({ id, slug, name, displayName }) => ({ value: `band:${slug}`, label: displayName ?? name, group: "Bands", passes: (by: Performers) => by.bandId === id })),
      ...named.filter((person) => person.key !== HUNTER_KEY && players.has(person.id)).map(({ id, slug, name }) => ({ value: `person:${slug}`, label: name, group: "People", passes: (by: Performers) => by.lineup.has(id) })),
    ],
  };
}
