import type { PrismaClient } from "@/generated/prisma/client";
import { countedPlayWhere, performedAtListedShowWhere } from "@/lib/data/counting";
import { allOf, ENTITY_FLAG, isShown, visibleWhere } from "@/lib/data/visibility";
import type { LineupFact } from "@/lib/people/appearances";
import { isSungDelivery, partSingers, singersOf } from "@/lib/membership/singers";
import { partWordsOfVocal } from "./part-words";

export interface SegmentSinger {
  work: { id: number; title: string; slug: string | null };
  showId: number;
  personId: number;
  /** The part sung, in lower case: "lead", "harmony", "backing". */
  role: string;
}

interface WalkOptions {
  /** Extra condition on the segments read, for a caller that needs only some of them. */
  where: object;
  /** The default singers of a work, by the work's id. */
  defaultSingersOf: (workId: number) => number[];
  hunterId: number | null;
  /** The lineup entries the rule reads; a read still running is awaited beside the walk's own reads. */
  lineup: LineupFact[] | Promise<LineupFact[]>;
  /** Which vocal entries count as singing besides the lead singers the rule names. */
  ownEntry: (vocal: { personId: number | null; role: string }) => boolean;
  /**
   * True to read every performed segment at a listed show, a studio session or an interview too
   * (item 222: a filter lists them), not only the counted plays. Only a filter sets it: a count
   * never does.
   */
  performed?: boolean;
}

/** The counted segments of public works that the walk reads, with the caller's extra condition. */
const walkedSegments = (where: object, performed: boolean) => allOf(performed ? performedAtListedShowWhere() : countedPlayWhere(), { work: visibleWhere("work") }, where);

/** The distinct values, without null. */
const ids = <T>(values: readonly (T | null)[]): T[] => [...new Set(values.filter((value): value is T => value !== null))];

/** A set as the rule places it: its show, the show's date, and the band of the set or the show. */
interface SetPlace {
  id: number;
  showId: number;
  bandId: number | null;
  isHunterBand: boolean;
  dateYear: number | null;
  dateMonth: number | null;
  dateDay: number | null;
}

/**
 * The sets by id, each with its show's date and the band the lineup rules look at: the set's own
 * band when it has one and it is public, else the show's. Two flat reads: the sets with their
 * show, then their bands.
 */
async function readSetPlaces(db: PrismaClient, setIds: number[]): Promise<SetPlace[]> {
  const sets = await db.set.findMany({ where: { id: { in: setIds } }, select: { id: true, showId: true, bandId: true, show: { select: { bandId: true, dateYear: true, dateMonth: true, dateDay: true } } } });
  const bandIds = ids(sets.flatMap((set) => [set.bandId, set.show.bandId]));
  const bands = new Map((await db.band.findMany({ where: { id: { in: bandIds } }, select: { id: true, isHunterBand: true, ...ENTITY_FLAG } })).map((band) => [band.id, band]));
  return sets.map(({ id, showId, bandId, show }) => {
    const own = bandId === null ? undefined : bands.get(bandId);
    const band = isShown(own) ? own : show.bandId === null ? undefined : bands.get(show.bandId);
    return { id, showId, bandId: isShown(own) ? own.id : show.bandId, isHunterBand: band?.isHunterBand ?? false, dateYear: show.dateYear, dateMonth: show.dateMonth, dateDay: show.dateDay };
  });
}

/**
 * The walk's reads (HSA-620), all flat, in two rounds. First the segments, as plain columns, and
 * beside them the public vocal entries of the caller's segments (few; the walk keeps those of the
 * segments it read). Then the sets (with show and bands) and the works, by id. One nested read
 * built a JSON value for every segment, about 8,000 for Hunter: a plan costly enough for Postgres
 * to compile it first (JIT), about 150 ms. Five queries, whatever the number of segments.
 */
async function readWalk(db: PrismaClient, where: object, performed: boolean) {
  const [segments, vocals] = await Promise.all([
    db.segment.findMany({ where: walkedSegments(where, performed), orderBy: { id: "asc" }, select: { id: true, delivery: true, workId: true, setId: true } }),
    db.vocalEntry.findMany({
      where: allOf(visibleWhere("vocalEntry"), { segment: where }),
      orderBy: { id: "asc" },
      select: { segmentId: true, personId: true, role: true, passageId: true, scopeNote: true, passage: { select: { id: true, label: true, role: true, ...ENTITY_FLAG } } },
    }),
  ]);
  const [sets, works] = await Promise.all([
    readSetPlaces(db, ids(segments.map((segment) => segment.setId))),
    db.work.findMany({ where: { id: { in: ids(segments.map((segment) => segment.workId)) } }, select: { id: true, title: true, slug: true, defaultDelivery: true } }),
  ]);
  const vocalsOf = new Map<number, typeof vocals>();
  for (const vocal of vocals) {
    const list = vocalsOf.get(vocal.segmentId);
    if (list) list.push(vocal);
    else vocalsOf.set(vocal.segmentId, [vocal]);
  }
  return { segments, sets: new Map(sets.map((set) => [set.id, set])), works: new Map(works.map((work) => [work.id, work])), vocalsOf };
}

/**
 * The lineup entries the rule reads for a work's segments: those of the work's default singers and
 * of Hunter. The rule ignores everyone else's, so a segment never scans every guest's entry.
 */
function lineupOfWork(lineup: readonly LineupFact[], defaultSingersOf: (workId: number) => number[], hunterId: number | null): (workId: number) => LineupFact[] {
  const ofPerson = new Map<number, LineupFact[]>();
  for (const entry of lineup) {
    const list = ofPerson.get(entry.personId);
    if (list) list.push(entry);
    else ofPerson.set(entry.personId, [entry]);
  }
  const ofWork = new Map<number, LineupFact[]>();
  return (workId) => {
    let list = ofWork.get(workId);
    if (!list) {
      list = [...new Set([...defaultSingersOf(workId), hunterId])].flatMap((id) => (id === null ? [] : (ofPerson.get(id) ?? [])));
      ofWork.set(workId, list);
    }
    return list;
  };
}

/**
 * The shared walk of the membership rule: every counted segment of a public work, mapped to its
 * singers by `singersOf` (a lead entry of the whole row, else the default singer when in the lineup,
 * else Hunter; only for sung segments). A person's own harmony, backing or part-only lead entry
 * counts as singing too, beside the song's singer, never in its place. A part-only lead is marked
 * as a part ("lead on the bridge"). One read of the segments, whatever the caller. `sangAt` and the
 * song list's "who sang it" map both use it, so they give one answer.
 */
export async function singersOfCountedSegments(db: PrismaClient, options: WalkOptions): Promise<SegmentSinger[]> {
  const [{ segments, sets, works, vocalsOf }, lineup] = await Promise.all([readWalk(db, options.where, options.performed ?? false), options.lineup]);
  const lineupOf = lineupOfWork(lineup, options.defaultSingersOf, options.hunterId);
  const out: SegmentSinger[] = [];
  for (const segment of segments) {
    const work = segment.workId === null ? undefined : works.get(segment.workId);
    const set = sets.get(segment.setId);
    if (!work || !set) continue;
    const vocals = vocalsOf.get(segment.id) ?? [];
    const singers = singersOf({
      vocals,
      defaultSingers: options.defaultSingersOf(work.id),
      isSung: isSungDelivery(segment.delivery ?? work.defaultDelivery),
      hunterId: options.hunterId,
      lineup: lineupOf(work.id),
      at: { bandId: set.bandId, isHunterBand: set.isHunterBand, showId: set.showId, setId: set.id, segmentId: segment.id, date: set },
    });
    // Harmony, backing and a lead of one part: the person sang, beside the song's singer.
    const own = partSingers(vocals)
      .filter((vocal) => options.ownEntry(vocal))
      .map((vocal) => ({
        personId: vocal.personId,
        // A part-only entry reads as a part ("lead on the bridge"), so it does not read as a lead of the song.
        role: partWordsOfVocal(vocal) ?? vocal.role.toLowerCase(),
      }));
    for (const singer of [...singers.people.map((p) => ({ personId: p.personId, role: p.role.toLowerCase() })), ...own]) {
      if (singer.personId === null) continue;
      out.push({ work: { id: work.id, title: work.title, slug: work.slug }, showId: set.showId, personId: singer.personId, role: singer.role });
    }
  }
  return out;
}
