import type { PrismaClient } from "@/generated/prisma/client";
import { bandSpans, recordSpan, workPageSummaries, type RecordSpan } from "@/lib/data/counting";
import { showLabelOf } from "@/lib/data/labels";
import { showIndex } from "@/lib/data/order";
import { nameToldApart, placeCounts, placeSpans, placeWithin, tree } from "@/lib/data/places";
import { FIND_LIMIT, type Found, type FoundItem } from "@/lib/data/search";
import { showsOfEachWho } from "@/lib/data/shows/public-list";
import { isVenueKind, placeKindLine } from "@/lib/data/wording";
import { getPrisma } from "@/lib/db";
import { bestMatch, compareMatches, type BestMatchKind, type MatchCandidate } from "@/lib/search/best-match";
import { loadShowLines } from "./selects";
import type { PublicShowLabel } from "./work-types";

/**
 * The records a search found, with their totals (HSA-678). A total is the one of the record's own
 * page: the listed shows of a place, a band or a person, and the counted plays of a song. Each kind
 * of record has its totals from the module that counts every record at once, so the number of
 * queries is fixed, however many records are found (R9).
 */

/** A found record with its totals, as a row of the results. */
export interface FoundRecord extends FoundItem, MatchCandidate {
  kind: BestMatchKind;
  /** Its name in a sentence: a place that shares its name says where it is ("Portland, OR"). */
  fullName: string;
  /** True for a venue: a show is at it. */
  isVenue: boolean;
  first: PublicShowLabel | null;
  last: PublicShowLabel | null;
  /** The places of the first and the last show in the show order, for a sort. Null with no show. */
  firstAt: number | null;
  lastAt: number | null;
  /** A person's shows, in the show order, when the count read them: the page lists the best match's shows from these. */
  showIds?: number[];
}

/** The groups of records on the page, in order (drawings `SearchBoston`, `SearchMelton`). */
const GROUPS = [
  { key: "places", heading: "Places", kinds: ["place"] },
  { key: "people", heading: "People and bands", kinds: ["person", "band"] },
  { key: "songs", heading: "Songs", kinds: ["work"] },
] as const satisfies readonly { key: string; heading: string; kinds: readonly BestMatchKind[] }[];

/** One group of found records: the best matches of it (`FIND_LIMIT`), and how many it has in all. */
export interface FoundTableGroup {
  key: (typeof GROUPS)[number]["key"];
  heading: string;
  found: number;
  records: FoundRecord[];
}

/** A record's span, with the shows themselves when its count read them. */
type FoundSpan = RecordSpan & Pick<FoundRecord, "showIds">;

/** The spans of the records of one kind, by ID; a record with no show has none. A fixed number of queries. */
async function spansOfKind(kind: BestMatchKind, ids: readonly number[], db: PrismaClient): Promise<ReadonlyMap<number, FoundSpan>> {
  if (ids.length === 0) return new Map();
  switch (kind) {
    case "place": {
      const [counts, spans] = await Promise.all([placeCounts(db), placeSpans(db)]);
      return new Map([...spans].map(([id, span]) => [id, { ...span, shows: counts.get(id)?.total ?? 0 }]));
    }
    case "band":
      return bandSpans(db);
    case "person": {
      const [index, { people }] = await Promise.all([showIndex(db), showsOfEachWho(db, ids)]);
      return new Map([...people].flatMap(([id, shows]) => {
        const span = recordSpan(index, shows);
        return span ? [[id, { ...span, showIds: index.sort([...shows], (show) => show) }] as const] : [];
      }));
    }
    case "work":
      return new Map([...(await workPageSummaries(db, ids))].map(([id, one]) => [id, { shows: one.timesPlayed, first: one.first, last: one.last, firstAt: one.firstPosition, lastAt: one.lastPosition }]));
  }
}

/** What the page says a place is, and its name in a sentence. */
async function placeFacts(db: PrismaClient): Promise<(id: number) => { kindWord: string; fullName: string | null; isVenue: boolean }> {
  const places = await tree(db);
  return (id) => {
    const kind = places.byId.get(id)?.kind ?? null;
    return { kindWord: placeKindLine(kind, placeWithin(places, id)), fullName: nameToldApart(places, id), isVenue: isVenueKind(kind) };
  };
}

/** A record before its first and last show have their dates. */
type CountedRecord = Omit<FoundRecord, "first" | "last"> & { span: RecordSpan | null };

async function recordsOfKind(kind: BestMatchKind, items: readonly FoundItem[], db: PrismaClient): Promise<CountedRecord[]> {
  if (items.length === 0) return [];
  const [spans, placeOf] = await Promise.all([spansOfKind(kind, items.map((item) => item.id), db), kind === "place" ? placeFacts(db) : null]);
  return items.map((item) => {
    const span = spans.get(item.id) ?? null;
    const place = placeOf?.(item.id);
    return { ...item, kind, kindWord: place?.kindWord ?? item.kindWord, fullName: place?.fullName ?? item.label, isVenue: place?.isVenue ?? false, shows: span?.shows ?? 0, firstAt: span?.firstAt ?? null, lastAt: span?.lastAt ?? null, showIds: span?.showIds, span };
  });
}

/**
 * The records found, by group, and the best match among all of them (`bestMatch`). A group lists
 * its best matches first (`compareMatches`), at most `FIND_LIMIT`; its count is of every match.
 */
export async function foundRecords(found: Pick<Found, "groups">, db: PrismaClient = getPrisma()): Promise<{ groups: FoundTableGroup[]; best: FoundRecord | null }> {
  const itemsOf = (kind: BestMatchKind) => found.groups.find((group) => group.kind === kind)?.items ?? [];
  const groups = await Promise.all(
    GROUPS.map(async ({ kinds, ...group }) => ({ ...group, all: (await Promise.all(kinds.map((kind) => recordsOfKind(kind, itemsOf(kind), db)))).flat().sort(compareMatches) })),
  );
  const best = bestMatch(groups.flatMap((group) => group.all));
  const listed = groups.map((group) => group.all.slice(0, FIND_LIMIT));
  const showIds = [...new Set([...listed.flat(), ...(best ? [best] : [])].flatMap(({ span }) => (span ? [span.first, span.last] : [])))];
  const labels = new Map((await loadShowLines(db, showIds)).map((row) => [row.id, showLabelOf(row)]));
  const dated = ({ span, ...record }: CountedRecord): FoundRecord => ({ ...record, first: (span && labels.get(span.first)) ?? null, last: (span && labels.get(span.last)) ?? null });
  return {
    groups: groups.flatMap(({ key, heading, all }, i) => (all.length > 0 ? [{ key, heading, found: all.length, records: listed[i].map(dated) }] : [])),
    best: best && dated(best),
  };
}
