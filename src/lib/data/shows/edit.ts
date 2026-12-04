import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import type { EditAttached, EditBillEntry, EditLineupEntry, EditSegment, EditSet, EditShowFacts, EditVocal, ShowEditData } from "@/lib/shows/edit-types";
import { instrumentChoices } from "@/lib/data/records/instruments";
import { readLineups, type ReadLineups } from "./edit-lineup";
import { adminHref, publicHref } from "@/lib/record-links";
import { legacyParts } from "@/lib/shows/legacy-view";
import { clockText } from "@/lib/data/wording";
import { adminShowName } from "@/lib/data/labels";
import { publicMarkOf } from "@/lib/data/visibility/filters";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { JOIN } from "./review-queries";
import { editNeighbours } from "./edit-neighbours";
import type { Tx } from "@/lib/data/changes/rows";
import { collectParts, rootKey } from "@/lib/data/compound/parts";

type SegmentRow = {
  id: number;
  rev: number;
  sortKey: string;
  delivery: string | null;
  extent: string;
  joinsNext: string;
  portionNote: string | null;
  summary: string | null;
  workId: number | null;
  work: { title: string; defaultDelivery: string | null } | null;
  cutAtStart: boolean;
  cutAtEnd: boolean;
  hasGaps: boolean;
  portion: Array<{ id: number; rev: number; passage: { label: string } }>;
  appearances: Array<{ id: number; rev: number; passage: { label: string } }>;
  renditions: Array<{ id: number; rev: number; description: string | null; passage: { label: string } | null }>;
  vocals: Array<{ id: number; rev: number; role: string; passageId: number | null; scopeNote: string | null; personId: number | null; person: { name: string } | null }>;
  variants: Array<{ id: number; rev: number }>;
  /** What a delete of the segment takes with it (`collectParts`). */
  attached?: EditAttached[];
};

/** The vocal entries of the whole song (no passage, no scope note). The others belong to the lyrics screen. */
const wholeSongVocals = (vocals: SegmentRow["vocals"]): EditVocal[] =>
  vocals.filter((v) => v.passageId === null && v.scopeNote === null).map((v) => ({ id: v.id, rev: v.rev, personId: v.personId, personName: v.person?.name ?? null, role: v.role }));

/** The segments of one set in stored order, by sort key (byte order, as the database sorts). */
export function orderSegments(rows: SegmentRow[], lineups: ReadonlyMap<number, EditLineupEntry[]> = new Map()): EditSegment[] {
  const list = [...rows].sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : a.id - b.id));
  return list.map((row, index): EditSegment => ({
    id: row.id,
    rev: row.rev,
    sortKey: row.sortKey,
    number: String(index + 1),
    workId: row.workId,
    workTitle: row.work?.title ?? null,
    delivery: row.delivery,
    extent: row.extent,
    joinsNext: row.joinsNext === "RUNS_INTO",
    portionNote: row.portionNote,
    summary: row.summary,
    workDefaultDelivery: row.work?.defaultDelivery ?? null,
    cutAtStart: row.cutAtStart,
    cutAtEnd: row.cutAtEnd,
    hasGaps: row.hasGaps,
    lineup: lineups.get(row.id) ?? [],
    vocals: wholeSongVocals(row.vocals),
    lyrics: {
      passages: row.portion.map((p) => p.passage.label),
      motifs: row.appearances.map((a) => a.passage.label),
      newWords: row.renditions.map((r) => r.passage?.label ?? r.description ?? "new words"),
    },
    attached: row.attached ?? [],
  }));
}

/** The sets in position order, each with its segments in reading order. */
function buildSets(
  sets: Array<{
    id: number;
    rev: number;
    position: number;
    setTypeId: number;
    incompleteReasonId: number | null;
    band: { id: number; name: string } | null;
    setType: { name: string; displayName: string };
  }>,
  segments: Array<SegmentRow & { setId: number }>,
  lineups: ReadLineups,
): EditSet[] {
  return sets.map((set) => ({
    id: set.id,
    rev: set.rev,
    position: set.position,
    setTypeId: set.setTypeId,
    setTypeName: set.setType.displayName || set.setType.name,
    band: set.band ? { id: set.band.id, label: set.band.name } : null,
    incompleteReasonId: set.incompleteReasonId,
    segments: orderSegments(segments.filter((s) => s.setId === set.id), lineups.bySegment),
    lineup: lineups.bySet.get(set.id) ?? [],
  }));
}

const placeLabel = (names: string[]) => names[0] ?? "Unnamed place";

/** One act on the bill, as the editor shows it: its name and its admin page. */
function billEntryOf(entry: {
  id: number;
  rev: number;
  position: number;
  role: string;
  certainty: string;
  actBandId: number | null;
  actPersonId: number | null;
  actBand: { name: string } | null;
  actPerson: { name: string } | null;
}): EditBillEntry {
  return {
    id: entry.id,
    rev: entry.rev,
    position: entry.position,
    role: entry.role,
    certainty: entry.certainty,
    actName: entry.actBand?.name ?? entry.actPerson?.name ?? "Unnamed act",
    actHref: entry.actBandId !== null ? adminHref("Band", entry.actBandId) : entry.actPersonId !== null ? adminHref("Person", entry.actPersonId) : null,
  };
}

/** The columns `factsOf` reads; the public mark comes with the entity. */
const FACTS_SELECT = {
  dateEndYear: true,
  dateEndMonth: true,
  dateEndDay: true,
  dateCertainty: true,
  timeLabel: true,
  scheduledTime: true,
  scheduledTimeCertainty: true,
  orderOnDate: true,
  showTypeId: true,
  hunterParticipationCertainty: true,
} as const;

/** The show's own facts beside the date, place and band (S8), as plain values for the editor. */
function factsOf(show: {
  dateEndYear: number | null;
  dateEndMonth: number | null;
  dateEndDay: number | null;
  dateCertainty: string;
  timeLabel: string | null;
  scheduledTime: Date | null;
  scheduledTimeCertainty: string;
  orderOnDate: number | null;
  showTypeId: number;
  hunterParticipationCertainty: string;
  entity: { isPublic: boolean };
}): EditShowFacts {
  return {
    endYear: show.dateEndYear,
    endMonth: show.dateEndMonth,
    endDay: show.dateEndDay,
    dateCertainty: show.dateCertainty,
    timeLabel: show.timeLabel,
    scheduledTime: show.scheduledTime === null ? null : clockText(show.scheduledTime),
    scheduledTimeCertainty: show.scheduledTimeCertainty,
    orderOnDate: show.orderOnDate,
    showTypeId: show.showTypeId,
    publicMark: publicMarkOf(show.entity),
    hunterCertainty: show.hunterParticipationCertainty,
  };
}

/**
 * Everything the show editor shows, for one show: fields, bill, sets with their segments and
 * the show's notes (public and private). A fixed number of queries, whatever the number of
 * segments. Returns null when the show does not exist. The caller has already checked the sign-in.
 */
export async function getShowEditData(id: number, db: PrismaClient = getPrisma()): Promise<ShowEditData | null> {
  const show = await db.show.findUnique({
    ...JOIN,
    where: { id },
    select: {
      id: true,
      rev: true,
      dateYear: true,
      dateMonth: true,
      dateDay: true,
      dateAsWritten: true,
      ...FACTS_SELECT,
      placeNameId: true,
      billedAs: true, legacyData: true, status: true,
      slug: true, entity: { select: { isPublic: true } },
      place: { select: { id: true, names: { orderBy: { position: "asc" }, select: { id: true, name: true } } } },
      placeName: { select: { name: true } },
      band: { select: { id: true, name: true, isHunterBand: true } },
      bill: {
        orderBy: { position: "asc" },
        select: { id: true, rev: true, position: true, role: true, certainty: true, actBandId: true, actPersonId: true, actBand: { select: { name: true } }, actPerson: { select: { name: true } } },
      },
    },
  });
  if (!show) return null;
  const [sets, setTypes, reasons, attachments, showTypes, hunter, neighbours] = await Promise.all([
    db.set.findMany({
      ...JOIN,
      where: { showId: id },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, rev: true, position: true, setTypeId: true, incompleteReasonId: true, band: { select: { id: true, name: true, isHunterBand: true } }, setType: { select: { name: true, displayName: true } } },
    }),
    db.setType.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true, displayName: true } }),
    db.incompleteReason.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
    db.noteAttachment.findMany({
      ...JOIN,
      where: { entityId: id },
      orderBy: { id: "asc" },
      select: { id: true, note: { select: { id: true, rev: true, body: true, isPublic: true, _count: { select: { attachments: true } } } } },
    }),
    db.showType.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
    db.person.findFirst({ where: { key: HUNTER_KEY }, select: { id: true, name: true } }),
    editNeighbours(db, id),
  ]);
  const segments = await db.segment.findMany({
    ...JOIN,
    where: { setId: { in: sets.map((set) => set.id) } },
    select: {
      id: true,
      rev: true,
      setId: true,
      sortKey: true,
      delivery: true,
      extent: true,
      joinsNext: true,
      portionNote: true,
      summary: true,
      workId: true,
      work: { select: { title: true, defaultDelivery: true } },
      cutAtStart: true,
      cutAtEnd: true,
      hasGaps: true,
      portion: { orderBy: { position: "asc" }, select: { id: true, rev: true, passage: { select: { label: true } } } },
      appearances: { orderBy: { id: "asc" }, select: { id: true, rev: true, passage: { select: { label: true } } } },
      renditions: { orderBy: { id: "asc" }, select: { id: true, rev: true, description: true, passage: { select: { label: true } } } },
      vocals: { orderBy: { id: "asc" }, select: { id: true, rev: true, role: true, passageId: true, scopeNote: true, personId: true, person: { select: { name: true } } } },
      variants: { orderBy: { id: "asc" }, select: { id: true, rev: true } },
    },
  });
  // What a delete of each segment takes with it: the shared walk, a fixed number of queries.
  const parts = await collectParts(db as unknown as Tx, segments.map((row) => ({ type: "Segment", id: row.id })), { alone: true });
  const withExtras = segments.map((row): SegmentRow & { setId: number } => ({ ...row, attached: parts.get(rootKey("Segment", row.id)) ?? [] }));
  const workKinds = await db.workKind.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } });
  const instruments = await instrumentChoices(db);
  const bandRows = new Map([show.band, ...sets.map((set) => set.band)].flatMap((band) => (band ? [[band.id, band] as const] : [])));
  const lineups = await readLineups(db, { id: show.id, date: { dateYear: show.dateYear, dateMonth: show.dateMonth, dateDay: show.dateDay }, bands: [...bandRows.values()] }, sets.map((set) => set.id), instruments, segments.map((row) => row.id));
  return {
    id: show.id,
    rev: show.rev,
    // `place.names` runs oldest first: the latest name is the last.
    title: adminShowName({ ...show, place: show.place ? { names: show.place.names.slice(-1) } : null }),
    slug: show.slug,
    neighbours,
    year: show.dateYear,
    month: show.dateMonth,
    day: show.dateDay,
    dateAsWritten: show.dateAsWritten,
    facts: factsOf(show),
    showTypes: showTypes.map((type) => ({ id: type.id, label: type.name })),
    hunter: hunter ? { id: hunter.id, label: hunter.name } : null,
    place: show.place
      ? { id: show.place.id, label: placeLabel(show.place.names.map((n) => n.name)), names: show.place.names.map((n) => ({ id: n.id, label: n.name })) }
      : null,
    placeNameId: show.placeNameId,
    billedAs: show.billedAs,
    band: show.band ? { id: show.band.id, label: show.band.name } : null,
    status: show.status,
    bill: show.bill.map(billEntryOf),
    lineup: lineups.show,
    lineupBands: lineups.bands,
    instruments,
    sets: buildSets(sets, withExtras, lineups),
    notes: attachments.map((row) => ({
      noteId: row.note.id,
      noteRev: row.note.rev,
      attachmentId: row.id,
      body: row.note.body,
      isPublic: row.note.isPublic,
      alsoAttachedTo: row.note._count.attachments - 1,
    })),
    setTypes: setTypes.map((type) => ({ id: type.id, label: type.displayName || type.name })),
    incompleteReasons: reasons.map((reason) => ({ id: reason.id, label: reason.name })),
    defaultWorkKindId: (workKinds.find((kind) => kind.name.toLowerCase() === "song") ?? workKinds[0])?.id ?? null,
    publicHref: show.entity.isPublic ? publicHref("Show", show.slug) : null,
    legacy: legacyParts(show.legacyData),
  };
}
