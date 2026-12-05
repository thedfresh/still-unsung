import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import type { EditAttached, EditChoice, EditLineupEntry, EditSegment, EditSegmentDetails, EditVocal } from "@/lib/shows/edit-types";

/** The columns of a segment that the show editor reads: one query for every segment of the show. */
export const SEGMENT_SELECT = {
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
  playedCertainty: true,
  workCertainty: true,
  wordsFromWork: { select: { id: true, title: true } },
  wordsFromCertainty: true,
  tuneFromWork: { select: { id: true, title: true } },
  tuneFromCertainty: true,
  wordsVersion: { select: { id: true, name: true, displayName: true } },
  tuneVersion: { select: { id: true, name: true, displayName: true } },
  deliveredBy: { select: { id: true, name: true } },
  deliveredByCertainty: true,
  wordsAsHeard: true,
  transcribedBy: { select: { id: true, name: true } },
  wordsPublic: true,
  portion: { orderBy: { position: "asc" }, select: { id: true, rev: true, passage: { select: { label: true } } } },
  appearances: { orderBy: { id: "asc" }, select: { id: true, rev: true, passage: { select: { label: true } } } },
  renditions: { orderBy: { id: "asc" }, select: { id: true, rev: true, description: true, passage: { select: { label: true } } } },
  vocals: { orderBy: { id: "asc" }, select: { id: true, rev: true, role: true, passageId: true, scopeNote: true, passage: { select: { label: true } }, personId: true, person: { select: { name: true } } } },
  variants: { orderBy: { id: "asc" }, select: { id: true, rev: true } },
  entity: { select: PANEL_ENTITY_SELECT },
} as const;

type Named = { id: number; name: string } | null;
type Titled = { id: number; title: string } | null;
type Versioned = { id: number; name: string; displayName: string | null } | null;

export type SegmentRow = {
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
  playedCertainty: string;
  workCertainty: string;
  wordsFromWork: Titled;
  wordsFromCertainty: string;
  tuneFromWork: Titled;
  tuneFromCertainty: string;
  wordsVersion: Versioned;
  tuneVersion: Versioned;
  deliveredBy: Named;
  deliveredByCertainty: string;
  wordsAsHeard: string | null;
  transcribedBy: Named;
  wordsPublic: boolean;
  portion: Array<{ id: number; rev: number; passage: { label: string } }>;
  appearances: Array<{ id: number; rev: number; passage: { label: string } }>;
  renditions: Array<{ id: number; rev: number; description: string | null; passage: { label: string } | null }>;
  vocals: Array<{ id: number; rev: number; role: string; passageId: number | null; scopeNote: string | null; passage?: { label: string } | null; personId: number | null; person: { name: string } | null }>;
  variants: Array<{ id: number; rev: number }>;
  /** The segment's own `entities` row: its public mark and page text. */
  entity: Parameters<typeof panelFieldsOf>[0];
  /** What a delete of the segment takes with it (`collectParts`). */
  attached?: EditAttached[];
};

type VocalRow = SegmentRow["vocals"][number];
const isWholeSong = (v: VocalRow) => v.passageId === null && v.scopeNote === null;
const vocalOf = (v: VocalRow): EditVocal => ({ id: v.id, rev: v.rev, personId: v.personId, personName: v.person?.name ?? null, role: v.role });

/** The vocal entries of the whole song (no passage, no scope note). The others belong to the lyrics screen. */
const wholeSongVocals = (vocals: VocalRow[]): EditVocal[] => vocals.filter(isWholeSong).map(vocalOf);

/** The vocal entries of part of the song, each with its scope: the passage label, else the scope note. */
const partVocals = (vocals: VocalRow[]): EditVocal[] =>
  vocals.filter((v) => !isWholeSong(v)).map((v) => ({ ...vocalOf(v), scope: v.passage?.label ?? v.scopeNote ?? `passage ${String(v.passageId)}` }));

const named = (row: Named): EditChoice | null => (row ? { id: row.id, label: row.name } : null);
const titled = (row: Titled): EditChoice | null => (row ? { id: row.id, label: row.title } : null);
/** A version reads by its display name where it has one (item 26). */
export const versionLabel = (row: { name: string; displayName: string | null }) => row.displayName || row.name;
const versioned = (row: Versioned): EditChoice | null => (row ? { id: row.id, label: versionLabel(row) } : null);

/** The facts the opened row sets beside the work, delivery and extent (HSA-229). */
function detailsOf(row: SegmentRow): EditSegmentDetails {
  return {
    playedCertainty: row.playedCertainty,
    workCertainty: row.workCertainty,
    wordsFrom: titled(row.wordsFromWork),
    wordsFromCertainty: row.wordsFromCertainty,
    tuneFrom: titled(row.tuneFromWork),
    tuneFromCertainty: row.tuneFromCertainty,
    wordsVersion: versioned(row.wordsVersion),
    tuneVersion: versioned(row.tuneVersion),
    deliveredBy: named(row.deliveredBy),
    deliveredByCertainty: row.deliveredByCertainty,
    wordsAsHeard: row.wordsAsHeard,
    transcribedBy: named(row.transcribedBy),
    wordsPublic: row.wordsPublic,
  };
}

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
    details: detailsOf(row),
    lineup: lineups.get(row.id) ?? [],
    vocals: wholeSongVocals(row.vocals),
    partVocals: partVocals(row.vocals),
    lyrics: {
      passages: row.portion.map((p) => p.passage.label),
      motifs: row.appearances.map((a) => a.passage.label),
      newWords: row.renditions.map((r) => r.passage?.label ?? r.description ?? "new words"),
    },
    attached: row.attached ?? [],
    ...panelFieldsOf(row.entity),
  }));
}
