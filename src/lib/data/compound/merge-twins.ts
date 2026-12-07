import { isUpdatable } from "@/lib/content-access";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { referrersOf } from "@/lib/data/compound/referrers";

/** Columns that do not tell two rows apart: the database sets them, or they only trace the import. */
export const NOT_COMPARED = new Set(["id", "rev", "createdAt", "updatedAt", "legacyId"]);

/**
 * What makes a row of the loser the twin of a row the survivor already has (HSA-403). An identical
 * row is a twin: the survivor's row stays, the loser's goes, and what hangs from it (notes,
 * citations, outside IDs) moves to the survivor's row. A row that differs in its role or its
 * instrument is not a twin: both move.
 * - `ignore`: columns that say where a row stands, not what it is.
 * - `only`: the columns that decide (a motif passage is the same passage by its key).
 * - `instruments`: the instruments of two entries must be the same.
 */
interface TwinRule {
  ignore?: readonly string[];
  only?: readonly string[];
  instruments?: boolean;
}

const TWIN_RULES: Readonly<Record<string, TwinRule>> = {
  Credit: { ignore: ["position"] },
  LineupEntry: { instruments: true },
  WorkSinger: {},
  SourceWork: { ignore: ["position"] },
  Citation: {},
  SuitePart: { ignore: ["position"] },
  Passage: { only: ["workId", "motifKey"] },
};

/** The two fields of a row that point at the same kind of record: a row that points at one record twice is a self-link, and goes. */
const SELF_LINKS: Readonly<Record<string, readonly [string, string]>> = {
  SuitePart: ["suiteWorkId", "partWorkId"],
  Reference: ["fromId", "toId"],
};

/** A row of the loser that goes in a merge, and where what hangs from it goes. */
export interface DroppedRow {
  model: string;
  id: number;
  rev: number;
  /** The survivor's row that takes what hangs from it; null for a self-link, whose attachments go with it. */
  keep: number | null;
  /** The columns that pointed at the loser, and the same row with the survivor in them. */
  before: Record<string, unknown>;
}

type Row = Record<string, unknown>;

/** True when a model's rows can be the twin of another row, or a self-link. */
export const hasTwinRule = (model: string): boolean => model in TWIN_RULES || model in SELF_LINKS;

/** The columns two rows are compared by. */
function comparedColumns(model: string, row: Row): Row {
  const rule = TWIN_RULES[model];
  const kept = Object.entries(row).filter(([name]) => (rule?.only ? rule.only.includes(name) : !NOT_COMPARED.has(name) && !(rule?.ignore ?? []).includes(name)));
  return Object.fromEntries(kept);
}

/** The instruments of one lineup entry, sorted. */
async function instrumentsOf(tx: Tx, entryId: number): Promise<number[]> {
  const rows = await delegateOf(tx, "LineupInstrument").findMany({ where: { lineupEntryId: entryId } });
  return rows.map((row) => row.instrumentId as number).sort((a, b) => a - b);
}

/** The survivor's row that is the twin of this row (with the survivor in its pointing columns), or null. */
export async function twinOf(tx: Tx, model: string, row: Row): Promise<number | null> {
  const rule = TWIN_RULES[model];
  if (!rule) return null;
  const columns = comparedColumns(model, row);
  // A motif passage with no key is not matched by its key: it is a passage of its own.
  if (rule.only && rule.only.some((name) => columns[name] === null)) return null;
  const found = await delegateOf(tx, model).findMany({ where: { ...columns, NOT: { id: row.id } }, orderBy: { id: "asc" } });
  for (const candidate of found) {
    if (rule.instruments && (await instrumentsOf(tx, candidate.id as number)).join() !== (await instrumentsOf(tx, row.id as number)).join()) continue;
    return candidate.id as number;
  }
  return null;
}

/**
 * The rows of the loser that go in a merge into the survivor: a twin of a row the survivor has, or a
 * link that would point at one record at both ends (the survivor as a part of itself). Read before
 * anything is written, so the edits and the detail rows of one merge agree.
 */
export async function droppedRows(tx: Tx, type: string, loserId: number, survivorId: number): Promise<DroppedRow[]> {
  const dropped: DroppedRow[] = [];
  for (const [model, fields] of referrersOf(type)) {
    if (!hasTwinRule(model) || !isUpdatable(model)) continue;
    const rows = await delegateOf(tx, model).findMany({ where: { OR: fields.map((field) => ({ [field]: loserId })) }, orderBy: { id: "asc" } });
    for (const row of rows) {
      if (model === type && (row.id === loserId || row.id === survivorId)) continue;
      const moved = { ...row, ...Object.fromEntries(fields.filter((field) => row[field] === loserId).map((field) => [field, survivorId])) };
      const ends = SELF_LINKS[model];
      if (ends && moved[ends[0]] === moved[ends[1]]) {
        dropped.push({ model, id: row.id as number, rev: row.rev as number, keep: null, before: row });
        continue;
      }
      const keep = await twinOf(tx, model, moved);
      if (keep !== null) dropped.push({ model, id: row.id as number, rev: row.rev as number, keep, before: row });
    }
  }
  return dropped;
}

/** The two ends of a self-link row, as the record IDs they pointed at before the merge. */
export const selfLinkEnds = (model: string, row: Row): [unknown, unknown] | null => {
  const ends = SELF_LINKS[model];
  return ends ? [row[ends[0]], row[ends[1]]] : null;
};
