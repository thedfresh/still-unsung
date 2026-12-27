import { dropWithJoins } from "@/lib/shows/join-chain";
import type { PublicNoteRow, PublicSegmentRow, SegmentStructureRow } from "@/lib/data/public/show-queries";
import type { PublicLineupLine, PublicNote, PublicSegment, PublicSinger, PublicVocal } from "@/lib/data/public/show-types";
import type { CountingMark } from "@/lib/data/counting";
import { isShown, publicName } from "@/lib/data/visibility";
import { isHunterKey } from "@/lib/people/hunter";
import { isSongLead } from "@/lib/membership/singers";
import { partWordsOfVocal } from "@/lib/data/membership/part-words";

export function groupNotes(rows: PublicNoteRow[]): Map<number, PublicNote[]> {
  const out = new Map<number, PublicNote[]>();
  for (const row of rows) {
    const list = out.get(row.entityId);
    if (list) list.push(row.note);
    else out.set(row.entityId, [row.note]);
  }
  return out;
}

/** What a set's rows are built from. */
export interface SegmentParts {
  details: Map<number, PublicSegmentRow>;
  notes: Map<number, PublicNote[]>;
  lineup: Map<number, PublicLineupLine[]>;
  /** The derived singers of each segment (`singersForSegment`): Hunter only beside another lead, never alone. */
  singers: Map<number, PublicSinger[]>;
  /** How each segment counts, from the counting module (`countedIn`). */
  counted: Map<number, CountingMark>;
  /** The segments Hunter sat out, from the counting module (`hunterSatOutIds`). Absent: none (a card, a lyric page). */
  satOut?: ReadonlySet<number>;
}

/** One segment of the set. A node is a structure row plus, for a public one, its details. */
interface Node {
  structure: SegmentStructureRow;
  detail: PublicSegmentRow | null;
  joinsNext: boolean;
}

function vocalsOf(row: PublicSegmentRow): PublicVocal[] {
  return row.vocals.map((vocal) => ({
    id: vocal.id,
    name: publicName(vocal.person),
    personSlug: isShown(vocal.person) ? vocal.person.slug : null,
    isHunter: vocal.person !== null && isHunterKey(vocal.person.key),
    role: vocal.role,
    songLead: isSongLead(vocal),
    partWords: partWordsOfVocal(vocal),
  }));
}

function segmentOf(row: PublicSegmentRow, joinsNext: boolean, parts: SegmentParts): PublicSegment {
  const work = isShown(row.work) ? row.work : null;
  const tune = row.tuneFromWork;
  return {
    id: row.id,
    workId: work?.id ?? null,
    workTitle: work?.title ?? null,
    workSlug: work?.slug ?? null,
    workIsHidden: row.work !== null && !isShown(row.work),
    workCertainty: row.workCertainty,
    // A segment with no work (an unknown song, talk) is not held back by a work kind.
    workCounts: row.work ? row.work.workKind.tickedByDefault : true,
    delivery: row.delivery,
    workDefaultDelivery: work?.defaultDelivery ?? null,
    extent: row.extent,
    counting: parts.counted.get(row.id) ?? null,
    portionNote: row.portionNote,
    playedCertainty: row.playedCertainty,
    cutAtStart: row.cutAtStart,
    cutAtEnd: row.cutAtEnd,
    hasGaps: row.hasGaps,
    tuneFrom: tune ? { title: isShown(tune) ? tune.title : null, certainty: row.tuneFromCertainty } : null,
    joinsNext,
    summary: row.summary,
    onShowPage: row.onShowPage,
    deliveredBy: publicName(row.deliveredBy),
    deliveredByHunter: row.deliveredBy !== null && isHunterKey(row.deliveredBy.key),
    deliveredByHidden: row.deliveredBy !== null && !isShown(row.deliveredBy),
    deliveredByCertainty: row.deliveredByCertainty,
    vocals: vocalsOf(row),
    derivedSingers: parts.singers.get(row.id) ?? [],
    lineup: parts.lineup.get(row.id) ?? [],
    hunterSatOut: parts.satOut?.has(row.id) ?? false,
    notes: parts.notes.get(row.id) ?? [],
  };
}

/**
 * The rows of one set: its public segments in stored order, as plain facts (item 148: a set is a
 * flat list, with no containers). `structure` holds every segment of the set, private ones too,
 * in order. A private segment drops out and the segue chain carries across it.
 */
export function flatRows(structure: readonly SegmentStructureRow[], parts: SegmentParts): PublicSegment[] {
  const nodes: Node[] = structure.map((row) => ({
    structure: row,
    detail: parts.details.get(row.id) ?? null,
    joinsNext: row.joinsNext === "RUNS_INTO",
  }));
  return dropWithJoins(nodes, (node) => node.detail !== null && isShown(node.structure)).map((node) =>
    segmentOf(node.detail as PublicSegmentRow, node.joinsNext, parts),
  );
}

/** The structure rows of each set, by set ID, in stored order. */
export function structureBySet(structure: readonly SegmentStructureRow[]): Map<number, SegmentStructureRow[]> {
  const out = new Map<number, SegmentStructureRow[]>();
  for (const row of structure) {
    const list = out.get(row.setId);
    if (list) list.push(row);
    else out.set(row.setId, [row]);
  }
  return out;
}
