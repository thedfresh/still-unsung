import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import type { EditBillEntry, EditSet, EditShowFacts, ShowEditData } from "@/lib/shows/edit-types";
import { orderSegments, SEGMENT_SELECT, type SegmentRow } from "./edit-segments";
import { instrumentChoices } from "@/lib/data/records/instruments";
import { readLineups, type ReadLineups } from "./edit-lineup";
import { adminHref, publicHref } from "@/lib/record-links";
import { legacyParts } from "@/lib/shows/legacy-view";
import { clockText } from "@/lib/data/wording";
import { usualWorkKindId } from "@/lib/data/wording/songs";
import { adminShowName } from "@/lib/data/labels";
import { MAIN_PLACE_NAME, mainNameOf } from "@/lib/data/places/main-name";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { JOIN } from "./review-queries";
import { bandStripeClass, bandThemeClass } from "@/lib/band-theme";
import { readPanels } from "./edit-panels";
import { readRecordings } from "./edit-recordings";
import { readTapeWant } from "./edit-tape-want";
import type { Tx } from "@/lib/data/changes/rows";
import { collectParts, rootKey } from "@/lib/data/compound/parts";

/** The sets in position order, each with its segments in reading order. */
function buildSets(
  sets: Array<{
    id: number;
    rev: number;
    legacyId: string | null;
    position: number;
    setTypeId: number;
    incompleteReasonId: number | null;
    band: { id: number; name: string } | null;
    setType: { name: string; displayName: string };
    entity: { isPublic: boolean; pageText: string | null };
  }>,
  segments: Array<SegmentRow & { setId: number }>,
  lineups: ReadLineups,
): EditSet[] {
  return sets.map((set) => ({
    id: set.id,
    rev: set.rev,
    legacyId: set.legacyId,
    position: set.position,
    setTypeId: set.setTypeId,
    setTypeName: set.setType.displayName || set.setType.name,
    band: set.band ? { id: set.band.id, label: set.band.name } : null,
    incompleteReasonId: set.incompleteReasonId,
    segments: orderSegments(segments.filter((s) => s.setId === set.id), lineups.bySegment),
    lineup: lineups.bySet.get(set.id) ?? [],
    ...panelFieldsOf(set.entity),
  }));
}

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
  entity: { isPublic: boolean; pageText: string | null };
}): EditBillEntry {
  return {
    id: entry.id,
    rev: entry.rev,
    position: entry.position,
    role: entry.role,
    certainty: entry.certainty,
    actBandId: entry.actBandId,
    actPersonId: entry.actPersonId,
    actName: entry.actBand?.name ?? entry.actPerson?.name ?? "Unnamed act",
    actHref: entry.actBandId !== null ? adminHref("Band", entry.actBandId) : entry.actPersonId !== null ? adminHref("Person", entry.actPersonId) : null,
    // The entry's own page text and public mark (HSA-358), for its record footer.
    ...panelFieldsOf(entry.entity),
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
  placeCertainty: true,
  statusCertainty: true,
  eventName: true,
  eventKindId: true,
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
  placeCertainty: string;
  statusCertainty: string;
  eventName: string | null;
  eventKindId: number | null;
  entity: { isPublic: boolean; pageText: string | null };
}): EditShowFacts {
  const { publicMark, pageText } = panelFieldsOf(show.entity);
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
    publicMark,
    pageText,
    hunterCertainty: show.hunterParticipationCertainty,
    placeCertainty: show.placeCertainty,
    statusCertainty: show.statusCertainty,
    eventName: show.eventName,
    eventKindId: show.eventKindId,
  };
}

/**
 * Everything the show editor shows, for one show: fields, bill, sets with their segments and
 * the record panel of the show, each set and each segment (`readPanels`). A fixed number of queries, whatever the number of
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
      slug: true, entity: { select: PANEL_ENTITY_SELECT },
      place: { select: { id: true, ...MAIN_PLACE_NAME } },
      placeName: { select: { name: true } },
      band: { select: { id: true, name: true, isHunterBand: true, slug: true } },
      bill: {
        orderBy: { position: "asc" },
        select: { id: true, rev: true, position: true, role: true, certainty: true, actBandId: true, actPersonId: true, actBand: { select: { name: true } }, actPerson: { select: { name: true } }, entity: { select: PANEL_ENTITY_SELECT } },
      },
    },
  });
  if (!show) return null;
  const [sets, setTypes, reasons, showTypes, eventKinds, hunter, recordings, tapes] = await Promise.all([
    db.set.findMany({
      ...JOIN,
      where: { showId: id },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, rev: true, legacyId: true, position: true, setTypeId: true, incompleteReasonId: true, band: { select: { id: true, name: true, isHunterBand: true } }, setType: { select: { name: true, displayName: true } }, entity: { select: PANEL_ENTITY_SELECT } },
    }),
    db.setType.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true, displayName: true } }),
    db.incompleteReason.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
    db.showType.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
    db.eventKind.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
    db.person.findFirst({ where: { key: HUNTER_KEY }, select: { id: true, name: true } }),
    readRecordings(db, id),
    readTapeWant(db, id, show.dateYear),
  ]);
  const segments = await db.segment.findMany({
    ...JOIN,
    where: { setId: { in: sets.map((set) => set.id) } },
    select: SEGMENT_SELECT,
  });
  // What a delete of each segment takes with it: the shared walk, a fixed number of queries.
  const parts = await collectParts(db as unknown as Tx, segments.map((row) => ({ type: "Segment", id: row.id })), { alone: true });
  const withExtras = segments.map((row): SegmentRow & { setId: number } => ({ ...row, attached: parts.get(rootKey("Segment", row.id)) ?? [] }));
  const workKinds = await db.workKind.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } });
  const instruments = await instrumentChoices(db);
  const bandRows = new Map([show.band, ...sets.map((set) => set.band)].flatMap((band) => (band ? [[band.id, band] as const] : [])));
  const lineups = await readLineups(db, { id: show.id, date: { dateYear: show.dateYear, dateMonth: show.dateMonth, dateDay: show.dateDay }, bands: [...bandRows.values()] }, sets.map((set) => set.id), instruments, segments.map((row) => row.id));
  // Each bill row, each lineup entry of the show, a set or a segment, and each singer entry of a whole song has a panel (HSA-346, HSA-352).
  const lineupIds = [...lineups.show, ...[...lineups.bySet.values()].flat(), ...[...lineups.bySegment.values()].flat()].map((entry) => entry.id);
  const builtSets = buildSets(sets, withExtras, lineups);
  const vocalIds = builtSets.flatMap((set) => set.segments.flatMap((segment) => segment.vocals.map((vocal) => vocal.id)));
  // HSA-372: each passage covered and each rendition has a panel too.
  const portion = segments.flatMap((row) => row.portion.map((entry) => entry.id));
  const renditions = segments.flatMap((row) => row.renditions.map((rendition) => rendition.id));
  const { panels, referenceKinds } = await readPanels(db, show.id, sets.map((set) => set.id), segments.map((row) => row.id), { bill: show.bill.map((entry) => entry.id), lineup: lineupIds, vocals: vocalIds, recordings: recordings.rows.map((r) => r.id), portion, renditions });
  const workIds = [...new Set(segments.flatMap((row) => (row.workId === null ? [] : [row.workId])))];
  const workPassageRows = await db.passage.findMany({ where: { workId: { in: workIds } }, select: { id: true, workId: true, label: true } });
  return {
    id: show.id,
    rev: show.rev,
    title: adminShowName(show),
    slug: show.slug,
    // The admin shows the show's own band, public or not, as the Shows index does.
    stripe: bandStripeClass(show.band),
    theme: bandThemeClass(show.band),
    year: show.dateYear,
    month: show.dateMonth,
    day: show.dateDay,
    dateAsWritten: show.dateAsWritten,
    facts: factsOf(show),
    showTypes: showTypes.map((type) => ({ id: type.id, label: type.name })),
    eventKinds: eventKinds.map((kind) => ({ id: kind.id, label: kind.name })),
    hunter: hunter ? { id: hunter.id, label: hunter.name } : null,
    place: show.place
      ? { id: show.place.id, label: mainNameOf(show.place) ?? "Unnamed place", names: show.place.names.map((n) => ({ id: n.id, label: n.name })), mainNameId: show.place.mainNameId }
      : null,
    placeNameId: show.placeNameId,
    billedAs: show.billedAs,
    band: show.band ? { id: show.band.id, label: show.band.name } : null,
    status: show.status,
    bill: show.bill.map(billEntryOf),
    lineup: lineups.show,
    lineupBands: lineups.bands,
    instruments,
    sets: builtSets,
    panels,
    referenceKinds,
    recordings: recordings.choices,
    recordingRows: recordings.rows,
    workPassageRows,
    recordingTypes: recordings.recordingTypes,
    linkSystems: recordings.linkSystems,
    setTypes: setTypes.map((type) => ({ id: type.id, label: type.displayName || type.name })),
    incompleteReasons: reasons.map((reason) => ({ id: reason.id, label: reason.name })),
    defaultWorkKindId: usualWorkKindId(workKinds),
    publicHref: show.entity.isPublic ? publicHref("Show", show.slug) : null,
    legacy: legacyParts(show.legacyData),
    // HSA-628: the tapes page entry, with its private reason, and the facts the rule reads.
    ...tapes,
  };
}
