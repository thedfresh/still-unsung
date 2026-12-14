import type { PrismaClient } from "@/generated/prisma/client";
import type { GroupedBand } from "@/lib/band-group";
import { bandMemberCounts } from "@/lib/data/membership";
import { personRoles } from "@/lib/data/people/roles";
import { workWordsProgress } from "@/lib/data/progress";
import { sourceCitationCounts } from "@/lib/data/sources/cited";
import { workCitationCounts } from "@/lib/data/works/cited";
import type { EntityKind, RecordFacts, SongFacts } from "@/lib/entity-lists";

/** One row of a catalogue list, as its loader reads it for the whole list. */
export interface EntityRow {
  id: number;
  name: string;
  updatedAt: Date;
  /** The shows of the record as its public page counts them (HSA-531, HSA-532); null when the kind has no count or the count was not read. */
  shows: number | null;
  /** A band row's colour: the fields that choose its group. Other kinds have none. */
  band?: GroupedBand;
  /** A work row: its first and last play (show IDs; null when never played) and the lyrics mark. */
  work?: { firstShow: number | null; lastShow: number | null; lyricsGroomed: boolean };
  /** A person, band, place or source row: the columns its loader reads with the list. */
  facts?: RecordFacts;
}

/** The own columns of one page's rows: a song's, or a person's, band's, place's or source's. */
export interface PageFacts {
  songs: Map<number, SongFacts> | null;
  records: Map<number, RecordFacts> | null;
}

/**
 * The columns that are read for one page only (HSA-531, HSA-532), on top of what the list's loader
 * read: a fixed number of queries, whatever the page holds, and none for an empty page.
 * - works: the years of the first and last play, the words documented and the citations (3);
 * - people: the roles (1); bands: the members (1); sources: the creators and the citations (2);
 * - places: none.
 */
export async function pageFacts(kind: EntityKind, db: PrismaClient, rows: readonly EntityRow[]): Promise<PageFacts> {
  if (rows.length === 0) return { songs: null, records: null };
  if (kind === "works") return { songs: await songFacts(db, rows), records: null };
  const ids = rows.map((row) => row.id);
  const own = (more: (id: number) => RecordFacts) => new Map(rows.map((row) => [row.id, { ...row.facts, ...more(row.id) }]));
  if (kind === "people") {
    const roles = await personRoles(db, ids);
    return { songs: null, records: own((id) => ({ roles: roles.get(id) ?? [] })) };
  }
  if (kind === "bands") {
    const members = await bandMemberCounts(db, ids);
    return { songs: null, records: own((id) => ({ members: members.get(id) ?? 0 })) };
  }
  if (kind === "sources") {
    const [citations, creators] = await Promise.all([
      sourceCitationCounts(db, ids),
      db.sourceCreator.findMany({ where: { sourceId: { in: ids } }, orderBy: [{ sourceId: "asc" }, { position: "asc" }], select: { sourceId: true, name: true } }),
    ]);
    const namesOf = new Map<number, string[]>();
    for (const creator of creators) namesOf.set(creator.sourceId, [...(namesOf.get(creator.sourceId) ?? []), creator.name]);
    return { songs: null, records: own((id) => ({ citations: citations.get(id) ?? 0, creators: namesOf.get(id) ?? [] })) };
  }
  return { songs: null, records: own(() => ({})) };
}

/**
 * The song list's own columns for one page of works (HSA-531): the years of the first and last
 * play, the lyrics mark, the words documented (the progress module) and the citations. Three
 * queries in all, whatever the page holds.
 */
async function songFacts(db: PrismaClient, rows: readonly EntityRow[]): Promise<Map<number, SongFacts>> {
  const ids = rows.map((row) => row.id);
  const showIds = [...new Set(rows.flatMap((row) => [row.work?.firstShow ?? null, row.work?.lastShow ?? null]).filter((id) => id !== null))];
  const [words, citations, shows] = await Promise.all([
    workWordsProgress(db, ids),
    workCitationCounts(db, ids),
    db.show.findMany({ where: { id: { in: showIds } }, select: { id: true, dateYear: true } }),
  ]);
  const yearOf = new Map(shows.map((show) => [show.id, show.dateYear]));
  const year = (id: number | null | undefined) => (id == null ? null : (yearOf.get(id) ?? null));
  return new Map(
    rows.map((row) => [
      row.id,
      {
        first: year(row.work?.firstShow),
        last: year(row.work?.lastShow),
        lyricsGroomed: row.work?.lyricsGroomed ?? false,
        words: words.get(row.id) ?? { done: 0, of: 0 },
        citations: citations.get(row.id) ?? 0,
      },
    ]),
  );
}
