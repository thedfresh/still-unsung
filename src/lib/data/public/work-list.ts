import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { holdsName } from "@/lib/data/search/fold";
import type { SongListQuery } from "@/lib/validation/song-list";
import { songsByTitle } from "@/lib/works/song-list";
import { allOf, performerPageWhere } from "@/lib/data/visibility";
import { listTitles, showLabelOf, TRADITIONAL, WRITER_KINDS, writerKind, writtenBy, writerLabels, writtenByText, type WriterCredit } from "@/lib/data/labels";
import { WRITER_GROUP_WORDS } from "@/lib/data/wording";
import { showIndex } from "@/lib/data/order";
import { songPerformances, summariesOfSongs } from "@/lib/data/counting";
import { performersOf, type Performers } from "@/lib/data/membership";
import { publicBands, type PublicBand } from "@/lib/data/shows/public-list-find";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { sortByName } from "@/lib/order/names";
import { publicWorksWithCredits } from "@/lib/data/labels/public-works";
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
 * Three filters, each on a module's answer: who wrote it (the credits, `writtenBy`), who sang it
 * and who played on it (`performersOf` of the membership module). Each picks one name from a list
 * (`writerPicks`, `songListNames`; user, 2026-12-23): the address holds a writer's key, or a slug.
 * A value counts when it is one of all the names of its pill, with no other pill applied; any other
 * value is no filter. So a pick never drops when a second pick leaves it no song: the list is then
 * empty. Each name has the count of songs it leaves among the other pills (HSA-673), and a name
 * with none is not offered, except the picked one. Each row carries its "Written by" column.
 * With a name picked, `picked` holds the header's setlists and years of the plays that pass.
 *
 * The quick "who wrote it" choices (`group`, HSA-682) are the "Written by" pill's other form: four
 * groups by `writerKind`, from the credits already read, so each song with a writer is in one.
 * A writer picked wins over a group. Each group's count follows the same rule as the names'.
 *
 * "Sung by" and "Played with" work song by song, not show by show (user, 2026-12-29): a guest on
 * one song of a show finds that song only. They pick performances, and one performance must pass
 * both. A row's numbers follow the performances that pass, so a singer's count is the one on the
 * person's page (`sangAt`). A song Hunter played alone in a band's set is not the band's. A song with no counted play among them reads as a song only heard.
 *
 * The search matches the title and the other names switched on to show, folded (no case, accents
 * or punctuation). It never matches a match spelling here, so a result never reveals one. The page
 * reads the list with no search: the browser applies it, on each row's `otherNames` (HSA-443). The
 * list is a few hundred works, in title order, with no pages.
 */
export async function listPublicSongs(query: SongListQuery, db: PrismaClient = getPrisma()): Promise<PublicSongList> {
  const [works, performed, bands] = await Promise.all([
    publicWorksWithCredits(db),
    songPerformances(db).then(async (all) => {
      const performers = await performersOf(db, all);
      return { all, performers, people: await pagePeople(db, performers.values()) };
    }),
    publicBands(db),
  ]);
  const ofWork = new Map(works.map((work) => [work.id, work]));
  const titles = listTitles(works);
  // Only the performances of a listed song: every name of the two pills must find one.
  const songs = new Set(works.flatMap((work) => (work.workKind.tickedByDefault ? [work.id] : [])));
  const performances = performed.all.flatMap((one) => {
    const by = performed.performers.get(one);
    return by && songs.has(one.workId) ? [{ one, by }] : [];
  });
  const picks = songListNames(performances.map(({ by }) => by), performed.people, bands);
  // "Written by" picks a writer (the person's key) or "traditional", from the writers of every listed song.
  const listedWorks = [...new Set(performances.map(({ one }) => one.workId))].flatMap((id) => ofWork.get(id) ?? []);
  const writers = writerLabels(listedWorks);
  const wroteNames = writerPicks(listedWorks, writers);
  // A pick applies when it is one of all the names of its pill, whatever the other pills hold; any other value is no filter.
  const chosen = { wrote: wroteNames.find((name) => name.value === query.wrote), sang: picks.sang.find((name) => name.value === query.sang), with: picks.with.find((name) => name.value === query.with) };
  // A quick "who wrote it" group (`writerKind`) is the "Written by" pill's other form: a writer picked wins, so both are never on.
  const writerGroup = chosen.wrote || query.group === "" ? null : query.group;
  const kindOf = new Map(works.map((work) => [work.id, writerKind(work)]));
  const pass = (pill: SongPill, { one, by }: (typeof performances)[number]) => {
    if (pill === "wrote") return chosen.wrote ? chosen.wrote.passes(ofWork.get(one.workId)) : writerGroup === null || kindOf.get(one.workId) === writerGroup;
    const pick = chosen[pill];
    return !pick || pick.passes(by);
  };
  const passesBut = (but: SongPill | null) => performances.filter((performance) => SONG_PILLS.every((pill) => pill === but || pass(pill, performance)));
  const kept = passesBut(null).map(({ one }) => one);
  // The count beside each name: the songs it leaves among the other pills, as the count beside the box counts them.
  const notWrote = passesBut("wrote");
  const groupCounts = songCounts(notWrote, ({ one }) => {
    const kind = kindOf.get(one.workId);
    return kind ? [kind] : [];
  });
  const nameCounts = {
    wrote: songCounts(notWrote, ({ one }) => {
      const work = ofWork.get(one.workId);
      return work ? [...writtenBy(work, writers).map((writer) => writer.key), ...(work.traditional ? ["traditional"] : [])] : [];
    }),
    sang: songCounts(passesBut("sang"), ({ by }) => picks.sangOf(by)),
    with: songCounts(passesBut("with"), ({ by }) => picks.withOf(by)),
  };
  const summaries = await summariesOfSongs(db, kept);
  // A song only heard or played only at a studio session is listed with no plays: a search finds it, no count holds it.
  const matching = works.filter((work) => summaries.has(work.id) && holdsName([work.title, ...work.shownOtherNames], query.q));
  const showIds = [...new Set(matching.flatMap((work) => {
    const summary = summaries.get(work.id);
    return summary ? [summary.first, summary.last] : [];
  }))];
  const [shows, index] = await Promise.all([loadShowLabels(db, showIds), showIndex(db)]);
  const labels = new Map(shows.map((row) => [row.id, showLabelOf(row)]));
  const rows: PublicSongRow[] = matching.map((work) => {
    const summary = summaries.get(work.id);
    const names = writtenBy(work, writers);
    return {
      id: work.id,
      title: titles.get(work.id) ?? work.title,
      slug: work.slug,
      plays: summary?.timesPlayed ?? 0,
      first: summary ? (labels.get(summary.first) ?? null) : null,
      last: summary ? (labels.get(summary.last) ?? null) : null,
      firstPosition: summary?.firstPosition ?? null,
      lastPosition: summary?.lastPosition ?? null,
      writtenBy: { text: writtenByText(work, names), names: work.traditional ? [{ label: TRADITIONAL, doubt: null }] : names.map(({ label, doubt }) => ({ label, doubt })) },
      otherNames: work.shownOtherNames,
      heardOnly: summary?.heardKinds ?? [],
    };
  });
  // With a name picked, the header's setlists and years are those of the counted plays that pass, never the archive's.
  const playedAt = new Set(kept.flatMap((one) => (one.heard === null ? [one.showId] : [])));
  const span = index.yearSpan(playedAt);
  const facts = writerGroup !== null || SONG_PILLS.some((pill) => chosen[pill]) ? { setlists: playedAt.size, span: span.first !== null && span.last !== null ? { first: span.first, last: span.last } : null } : null;
  // A name that leaves no song is not offered, but the picked name always is, so its button keeps it.
  const shown = (pill: SongPill, names: readonly SongListName[]): SongListName[] =>
    names.flatMap(({ value, label, group }) => {
      const count = nameCounts[pill].get(value) ?? 0;
      return count > 0 || value === chosen[pill]?.value ? [{ value, label, ...(group ? { group } : {}), count }] : [];
    });
  // The four groups always show, each with its count, so a reader sees what a click leaves.
  const groups = { options: WRITER_KINDS.map((value) => ({ value, label: WRITER_GROUP_WORDS[value], count: groupCounts.get(value) ?? 0 })), on: writerGroup };
  return songsByTitle(rows, { wrote: shown("wrote", wroteNames), sang: shown("sang", picks.sang), with: shown("with", picks.with) }, facts, groups);
}

/** The song list's three pills, by their names in the address. */
const SONG_PILLS = ["wrote", "sang", "with"] as const;
type SongPill = (typeof SONG_PILLS)[number];

/**
 * How many songs each name leaves (HSA-673), counted as the count beside the search box counts
 * rows (`countedShown`): the songs with a counted play, or every song when none has one.
 * `namesOf` gives the values of the names a performance passes.
 */
function songCounts<T extends { one: { workId: number; heard: unknown } }>(performances: readonly T[], namesOf: (performance: T) => readonly string[]): Map<string, number> {
  const played = new Map<string, Set<number>>();
  const heard = new Map<string, Set<number>>();
  for (const performance of performances) {
    for (const value of namesOf(performance)) {
      const into = performance.one.heard === null ? played : heard;
      const works = into.get(value) ?? new Set<number>();
      works.add(performance.one.workId);
      into.set(value, works);
    }
  }
  return new Map([...new Set([...played.keys(), ...heard.keys()])].map((value) => [value, played.get(value)?.size || heard.get(value)?.size || 0]));
}

/** A work as the "Written by" pill reads it. */
type WriterWork = { traditional: boolean; credits: readonly WriterCredit[] };

/**
 * The names of the "Written by" pill: each writer of a listed song by the whole name, and
 * Traditional when a listed song is traditional, in name order. Each finds a song. The value is
 * the person's key, so two people of one name stay apart.
 */
function writerPicks(works: readonly WriterWork[], labels: ReadonlyMap<string, string>): (SongListName & { passes: (work: WriterWork | undefined) => boolean })[] {
  const people = new Map<string, string>();
  for (const work of works) for (const one of writtenBy(work, labels)) people.set(one.key, one.name);
  const writers = [...people].map(([key, name]) => ({
    value: key,
    label: name,
    passes: (work: WriterWork | undefined) => work !== undefined && writtenBy(work, labels).some((one) => one.key === key),
  }));
  const traditional = works.some((work) => work.traditional) ? [{ value: "traditional", label: TRADITIONAL, passes: (work: WriterWork | undefined) => work?.traditional === true }] : [];
  return sortByName([...writers, ...traditional], (name) => name.label);
}

/** A person with a page (`performerPageWhere`), for a list of names. */
interface PagePerson {
  id: number;
  name: string;
  slug: string | null;
  key: string;
}

/** The people with a page among those who sang or played these performances. One query. */
function pagePeople(db: PrismaClient, performers: Iterable<Performers>): Promise<PagePerson[]> {
  const found = new Set<number>();
  for (const { singers, lineup } of performers) for (const some of [singers, lineup]) for (const id of some) found.add(id);
  return db.person.findMany({ where: allOf({ id: { in: [...found] } }, performerPageWhere()), select: { id: true, name: true, slug: true, key: true } });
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
function songListNames(
  performers: readonly Performers[],
  people: readonly PagePerson[],
  bands: readonly PublicBand[],
): { sang: SongListPick[]; with: SongListPick[]; sangOf: (by: Performers) => string[]; withOf: (by: Performers) => string[] } {
  const [singers, players, bandIds] = [new Set<number>(), new Set<number>(), new Set<number | null>()];
  for (const by of performers) {
    for (const id of by.singers) singers.add(id);
    for (const id of by.lineup) players.add(id);
    bandIds.add(by.bandId);
  }
  const named = sortByName(people.filter((person) => person.slug !== null), (person) => person.name);
  // Each name's value in the address, made once: the counts below ask for it at every performance.
  const singerValue = new Map(named.map((person) => [person.id, person.slug ?? ""]));
  const playerValue = new Map(named.map((person) => [person.id, `person:${person.slug}`]));
  const bandValue = new Map(bands.flatMap((band) => (band.slug ? [[band.id, `band:${band.slug}`] as const] : [])));
  const valuesOf = (ids: Iterable<number>, of: ReadonlyMap<number, string>, into: string[] = []) => {
    for (const id of ids) {
      const value = of.get(id);
      if (value) into.push(value);
    }
    return into;
  };
  return {
    // The values of the names a performance passes: what each name's count adds up.
    sangOf: (by) => valuesOf(by.singers, singerValue),
    withOf: (by) => valuesOf(by.lineup, playerValue, valuesOf(by.bandId === null ? [] : [by.bandId], bandValue)),
    sang: named.filter((person) => singers.has(person.id)).map(({ id, slug, name }) => ({ value: slug ?? "", label: name, passes: (by) => by.singers.has(id) })),
    with: [
      ...bands.filter((band) => band.slug !== null && bandIds.has(band.id)).map(({ id, slug, name, displayName }) => ({ value: `band:${slug}`, label: displayName ?? name, group: "Bands", passes: (by: Performers) => by.bandId === id })),
      ...named.filter((person) => person.key !== HUNTER_KEY && players.has(person.id)).map(({ id, slug, name }) => ({ value: `person:${slug}`, label: name, group: "People", passes: (by: Performers) => by.lineup.has(id) })),
    ],
  };
}
