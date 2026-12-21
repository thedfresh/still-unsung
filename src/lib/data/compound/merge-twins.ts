import { isUpdatable } from "@/lib/content-access";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { referrersOf } from "@/lib/data/compound/referrers";

/** Columns that do not tell two rows apart: the database sets them, or they only trace the import. */
export const NOT_COMPARED = new Set(["id", "rev", "createdAt", "updatedAt", "legacyId"]);

/**
 * What makes a row of the loser the twin of a row the survivor already has (HSA-403). An identical
 * row is a twin: the survivor's row stays, the loser's goes, and what hangs from it (notes,
 * citations, outside IDs) moves to the survivor's row. A row that differs in its role is not a
 * twin: both move. Two lineup entries of one context are twins even when their instruments differ:
 * the kept entry takes the union of the instruments (and sings if either sings).
 * - `ignore`: columns that say where a row stands, not what it is.
 * - `ignoreWhenMoved`: columns ignored only when this field is the one that moves to the survivor.
 *   A suite link ignores its position when the suite merges; when the part merges, a link at
 *   another position is a repeated part, and both stay.
 * - `only`: the columns that decide (a motif passage is the same passage by its key).
 */
interface TwinRule {
  ignore?: readonly string[];
  ignoreWhenMoved?: Readonly<Record<string, readonly string[]>>;
  only?: readonly string[];
}

const TWIN_RULES: Readonly<Record<string, TwinRule>> = {
  Credit: { ignore: ["position"] },
  LineupEntry: { ignore: ["sings"] },
  WorkSinger: {},
  SourceWork: { ignore: ["position"] },
  Citation: {},
  SuitePart: { ignoreWhenMoved: { suiteWorkId: ["position"] } },
  Passage: { only: ["workId", "motifKey"] },
  // One tapes entry per show (HSA-626): when both shows of a merge have one, the survivor's stays.
  ShowTapeWant: { only: ["showId"] },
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
function comparedColumns(model: string, row: Row, moving: readonly string[]): Row {
  const rule = TWIN_RULES[model];
  const skipped = [...(rule?.ignore ?? []), ...moving.flatMap((field) => rule?.ignoreWhenMoved?.[field] ?? [])];
  const kept = Object.entries(row).filter(([name]) => (rule?.only ? rule.only.includes(name) : !NOT_COMPARED.has(name) && !skipped.includes(name)));
  return Object.fromEntries(kept);
}

/**
 * The survivor's row that is the twin of this row (with the survivor in its pointing columns), or
 * null. `moving` names the columns that point at the loser and now point at the survivor.
 */
export async function twinOf(tx: Tx, model: string, row: Row, moving: readonly string[] = []): Promise<number | null> {
  const rule = TWIN_RULES[model];
  if (!rule) return null;
  const columns = comparedColumns(model, row, moving);
  // A motif passage with no key is not matched by its key: it is a passage of its own.
  if (rule.only && rule.only.some((name) => columns[name] === null)) return null;
  const found = await delegateOf(tx, model).findFirst({ where: { ...columns, NOT: { id: row.id } }, orderBy: { id: "asc" }, select: { id: true } });
  return found ? (found.id as number) : null;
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
      const keep = await twinOf(tx, model, moved, fields.filter((field) => row[field] === loserId));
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

/** What a lineup entry that joins the kept one adds to it: the instruments it lacked, and singing. */
export interface LineupJoin {
  /** The names of the instruments the kept entry did not have. */
  instruments: string[];
  /** True when the entry that goes sings and the kept one did not. */
  sings: boolean;
}

/** What a dropped lineup entry adds to the entry that takes its place. Null when it adds nothing: a plain copy. */
export async function lineupJoin(tx: Tx, row: DroppedRow): Promise<LineupJoin | null> {
  if (row.model !== "LineupEntry" || row.keep === null) return null;
  const idsOf = async (entryId: number) => (await delegateOf(tx, "LineupInstrument").findMany({ where: { lineupEntryId: entryId } })).map((item) => item.instrumentId as number);
  const have = new Set(await idsOf(row.keep));
  const added = (await idsOf(row.id)).filter((id) => !have.has(id));
  const names = (await delegateOf(tx, "Instrument").findMany({ where: { id: { in: added } }, orderBy: { position: "asc" } })).map((item) => (item.displayName ?? item.name) as string);
  const kept = await delegateOf(tx, "LineupEntry").findUnique({ where: { id: row.keep } });
  const sings = row.before.sings === true && kept?.sings !== true;
  return names.length > 0 || sings ? { instruments: names, sings } : null;
}
