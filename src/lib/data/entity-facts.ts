import type { PrismaClient } from "@/generated/prisma/client";
import type { GroupedBand } from "@/lib/band-group";
import { bandMemberCounts } from "@/lib/data/membership";
import { personRoles } from "@/lib/data/people/roles";
import { showIndex } from "@/lib/data/order";
import { workWordsProgress } from "@/lib/data/progress";
import { sourceCitationCounts } from "@/lib/data/sources/cited";
import { sourceListDates } from "@/lib/data/sources/list-date";
import { workCitationCounts } from "@/lib/data/works/cited";
import type { EntityKind, RecordFacts, SongFacts } from "@/lib/entity-lists";

/** One row of a catalogue list, as its loader reads it for the whole list. */
export interface EntityRow {
  id: number;
  name: string;
  updatedAt: Date;
  /** The names the grid's search matches (HSA-548): those the admin name search reads (`matchNames`, scope "all"), and a key. */
  names?: string[];
  /** The shows of the record as its public page counts them (HSA-531, HSA-532); null when the kind has no count or the count was not read. */
  shows: number | null;
  /** A band row's colour: the fields that choose its group. Other kinds have none. */
  band?: GroupedBand;
  /** A work row: the shows of its Shows count (show IDs) and the lyrics mark. */
  work?: { showIds: readonly number[]; lyricsGroomed: boolean };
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
 * - works: the words documented and the citations (2); the years come from the show index;
 * - people: the roles (1); bands: the members (1); sources: the creators, the citations and the dates (4);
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
    const [citations, dates, creators] = await Promise.all([
      sourceCitationCounts(db, ids),
      sourceListDates(db, ids),
      db.sourceCreator.findMany({ where: { sourceId: { in: ids } }, orderBy: [{ sourceId: "asc" }, { position: "asc" }], select: { sourceId: true, name: true } }),
    ]);
    const namesOf = new Map<number, string[]>();
    for (const creator of creators) namesOf.set(creator.sourceId, [...(namesOf.get(creator.sourceId) ?? []), creator.name]);
    return { songs: null, records: own((id) => ({ citations: citations.get(id) ?? 0, date: dates.get(id) ?? null, creators: namesOf.get(id) ?? [] })) };
  }
  return { songs: null, records: own(() => ({})) };
}

/**
 * The song list's own columns for one page of works (HSA-531): the years of the first and last
 * play, the lyrics mark, the words documented (the progress module) and the citations. Two
 * queries and the request's show index, whatever the page holds.
 */
async function songFacts(db: PrismaClient, rows: readonly EntityRow[]): Promise<Map<number, SongFacts>> {
  const ids = rows.map((row) => row.id);
  // The show index is the request's one whole-archive pass (the loader read it): the years cost no query.
  const [words, citations, index] = await Promise.all([workWordsProgress(db, ids), workCitationCounts(db, ids), showIndex(db)]);
  return new Map(
    rows.map((row) => [
      row.id,
      {
        // The earliest and latest counted show that has a year (HSA-541): a show with no year is passed over.
        ...index.yearSpan(row.work?.showIds ?? []),
        lyricsGroomed: row.work?.lyricsGroomed ?? false,
        words: words.get(row.id) ?? { done: 0, of: 0 },
        citations: citations.get(row.id) ?? 0,
      },
    ]),
  );
}
