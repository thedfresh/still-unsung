import { publicMarkField } from "@/lib/data/visibility/filters";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import type { EditBillEntry, EditSegment, EditChoice, EditLineupEntry, EditPanel, EditTapeWant, EditVocal, SegmentLyricRecords } from "@/lib/shows/edit-types";
import { getShowEditData } from "./edit";
import { LYRIC_RECORDS_SELECT, lyricRecordsOf } from "./edit-segments";

/**
 * What hangs from a show that the MCP `get_record` gives the agent (HSA-345): the sets and their
 * segments in order, with their own fields (HSA-348), the bill, the lineup entries of the show, each set and each segment, each segment's vocal entries and lyric
 * records (HSA-368), and the mentions (references) of the show, each set and each segment. Each comes with the `id` and
 * `rev` an update or a delete takes, and plain names next to the IDs. It reads through the show
 * editor's read (`getShowEditData`), so the editor and the agent see the same records.
 * Private records are included, as in every MCP read.
 */

export interface AgentLineupEntry {
  id: number;
  rev: number;
  personId: number;
  person: string;
  absent: boolean;
  sings: boolean;
  certainty: string;
  memberOverride: string | null;
  /** `LineupInstrument` rows: no `rev`; a delete takes the `id` only. */
  instruments: Array<{ id: number | null; instrumentId: number; instrument: string }>;
}

export interface AgentVocal {
  id: number;
  rev: number;
  personId: number | null;
  /** Null: a singer who is not known. */
  person: string | null;
  role: string;
  /** Null for the whole song; else the passage label or the scope note. */
  scope: string | null;
}

export interface AgentMention {
  id: number;
  rev: number;
  referenceKindId: number;
  kind: string;
  toId: number;
  to: string;
  saidById: number | null;
  saidBy: string | null;
  certainty: string;
}

/**
 * HSA-368: a segment's lyric records. `portion`: the passages covered, in the order sung;
 * `variants`: the ticks (`SegmentVariant`; an untick deletes the tick); `renditions`: the changes
 * in this row only, with their private wording.
 */
export interface AgentSegmentParts extends SegmentLyricRecords {
  id: number;
  rev: number;
  setId: number;
  sortKey: string;
  workTitle: string | null;
  /** The segment's stored columns (`workId`, `extent`, `wordsVersionId`…), as stored, not as the save would write them. */
  [column: string]: unknown;
  lineup: AgentLineupEntry[];
  vocals: AgentVocal[];
  mentions: AgentMention[];
}

/** HSA-348: a set's own fields, by column name, with the names of its type and band. */
export interface AgentSetParts {
  id: number;
  rev: number;
  legacyId: string | null;
  showId: number;
  position: number;
  setTypeId: number;
  setType: string;
  bandId: number | null;
  band: string | null;
  incompleteReasonId: number | null;
  lineup: AgentLineupEntry[];
  mentions: AgentMention[];
  segments: AgentSegmentParts[];
}

export interface AgentShowParts {
  /** As the editor reads it: the act's IDs, its name (`actName`) and its admin page. */
  bill: EditBillEntry[];
  lineup: AgentLineupEntry[];
  mentions: AgentMention[];
  sets: AgentSetParts[];
  /**
   * HSA-628: the show's entry for "Tapes we're looking for" (`ShowTapeWant`): the choice, the
   * private reason, the public note and the mark "A tape is known to exist" (HSA-646), with its id
   * and rev; null when the show has none (Automatic, no note, not marked).
   */
  tapeWant: EditTapeWant | null;
}

const labelsOf = (choices: EditChoice[]) => new Map(choices.map((choice) => [choice.id, choice.label]));

function lineupOf(entries: EditLineupEntry[], instruments: Map<number, string>): AgentLineupEntry[] {
  return entries.map((entry) => ({
    id: entry.id,
    rev: entry.rev,
    personId: entry.personId,
    person: entry.personName,
    absent: entry.absent,
    sings: entry.sings,
    certainty: entry.certainty,
    memberOverride: entry.memberOverride ?? null,
    instruments: entry.instruments.map((pick) => ({ id: pick.id, instrumentId: pick.instrumentId, instrument: instruments.get(pick.instrumentId) ?? `Instrument ${pick.instrumentId}` })),
  }));
}

const vocalOf = (vocal: EditVocal): AgentVocal => ({ id: vocal.id, rev: vocal.rev, personId: vocal.personId, person: vocal.personName, role: vocal.role, scope: vocal.passage?.label ?? vocal.scopeNote });

function mentionsOf(panel: EditPanel | undefined, kinds: Map<number, string>): AgentMention[] {
  return (panel?.mentions ?? []).flatMap((mention) =>
    mention.id === null || mention.target === null
      ? []
      : [
          {
            id: mention.id,
            rev: mention.rev,
            referenceKindId: mention.referenceKindId,
            kind: kinds.get(mention.referenceKindId) ?? `Kind ${mention.referenceKindId}`,
            toId: mention.target.id,
            to: mention.target.label,
            saidById: mention.saidBy?.id ?? null,
            saidBy: mention.saidBy?.label ?? null,
            certainty: mention.certainty,
          },
        ],
  );
}

/** A segment's stored columns by name, straight from the editor's read: no tidying, no talk reset. */
function storedColumns(segment: EditSegment): Record<string, unknown> {
  const d = segment.details;
  return {
    workId: segment.workId,
    workCertainty: d.workCertainty,
    wordsFromWorkId: d.wordsFrom?.id ?? null,
    wordsFromCertainty: d.wordsFromCertainty,
    tuneFromWorkId: d.tuneFrom?.id ?? null,
    tuneFromCertainty: d.tuneFromCertainty,
    wordsVersionId: d.wordsVersion?.id ?? null,
    tuneVersionId: d.tuneVersion?.id ?? null,
    delivery: segment.delivery,
    deliveredById: d.deliveredBy?.id ?? null,
    deliveredByCertainty: d.deliveredByCertainty,
    playedCertainty: d.playedCertainty,
    extent: segment.extent,
    cutAtStart: segment.cutAtStart,
    cutAtEnd: segment.cutAtEnd,
    hasGaps: segment.hasGaps,
    joinsNext: segment.joinsNext ? "RUNS_INTO" : "STOPS",
    portionNote: segment.portionNote,
    summary: segment.summary,
    wordsAsHeard: d.wordsAsHeard,
    transcribedById: d.transcribedBy?.id ?? null,
    wordsPublic: d.wordsPublic,
    onShowPage: d.onShowPage,
    pageText: segment.pageText === "" ? null : segment.pageText,
    ...publicMarkField(segment.publicMark),
  };
}

/** The parts of one show for the agent, or null when the show does not exist. */
export async function showPartsForAgent(id: number, db: PrismaClient = getPrisma()): Promise<AgentShowParts | null> {
  const data = await getShowEditData(id, db);
  if (!data) return null;
  // The lyric records come from the segment rows here, not from the editor's read: its client payload never needs them.
  const lyricRows = await db.segment.findMany({ where: { set: { showId: id } }, select: LYRIC_RECORDS_SELECT });
  const lyricsOf = new Map(lyricRows.map((row) => [row.id, lyricRecordsOf(row)]));
  const noLyrics: SegmentLyricRecords = { portion: [], variants: [], renditions: [] };
  const instruments = labelsOf(data.instruments);
  const kinds = labelsOf(data.referenceKinds);
  return {
    bill: data.bill,
    lineup: lineupOf(data.lineup, instruments),
    mentions: mentionsOf(data.panels.show, kinds),
    sets: data.sets.map((set) => ({
      id: set.id,
      rev: set.rev,
      legacyId: set.legacyId ?? null,
      showId: id,
      position: set.position,
      setTypeId: set.setTypeId,
      setType: set.setTypeName,
      bandId: set.band?.id ?? null,
      band: set.band?.label ?? null,
      incompleteReasonId: set.incompleteReasonId,
      lineup: lineupOf(set.lineup, instruments),
      mentions: mentionsOf(data.panels[`set-${set.id}`], kinds),
      segments: set.segments.map((segment) => ({
        ...storedColumns(segment),
        id: segment.id,
        rev: segment.rev,
        legacyId: segment.legacyId ?? null,
        setId: set.id,
        sortKey: segment.sortKey,
        workTitle: segment.workTitle,
        lineup: lineupOf(segment.lineup, instruments),
        vocals: segment.vocals.map(vocalOf),
        mentions: mentionsOf(data.panels[`seg-${segment.id}`], kinds),
        ...(lyricsOf.get(segment.id) ?? noLyrics),
      })),
    })),
    tapeWant: data.tapeWant ?? null,
  };
}
