import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import type { EditBillEntry, EditChoice, EditLineupEntry, EditPanel, EditVocal, SegmentLyricRecords } from "@/lib/shows/edit-types";
import { getShowEditData } from "./edit";
import { LYRIC_RECORDS_SELECT, lyricRecordsOf } from "./edit-segments";

/**
 * What hangs from a show that the MCP `get_record` gives the agent (HSA-345): the bill, the
 * lineup entries of the show, each set and each segment, each segment's vocal entries and lyric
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
  lineup: AgentLineupEntry[];
  vocals: AgentVocal[];
  mentions: AgentMention[];
}

export interface AgentSetParts {
  id: number;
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
      lineup: lineupOf(set.lineup, instruments),
      mentions: mentionsOf(data.panels[`set-${set.id}`], kinds),
      segments: set.segments.map((segment) => ({
        id: segment.id,
        lineup: lineupOf(segment.lineup, instruments),
        vocals: segment.vocals.map(vocalOf),
        mentions: mentionsOf(data.panels[`seg-${segment.id}`], kinds),
        ...(lyricsOf.get(segment.id) ?? noLyrics),
      })),
    })),
  };
}
