// The place module's pure walk; a relative path, because the import runs this under Node.
// eslint-disable-next-line no-restricted-imports
import { chainOf } from "../../places/tree.ts";
// The citation aspects' pure table; a relative path, for the same reason.
// eslint-disable-next-line no-restricted-imports
import { ASPECT_KINDS, aspectRefusal } from "../../citations/aspects.ts";
// The partial-date range rule; a relative path, for the same reason.
// eslint-disable-next-line no-restricted-imports
import { datePartsOf, endDatePartsOf, endFollowsStart } from "../../order/date-range.ts";
// The date validity check the editors' date boxes use; a relative path, for the same reason.
// eslint-disable-next-line no-restricted-imports
import { dateSpanProblem, orderOnDateProblem } from "../../dates/validity.ts";
import { isAlbumKind } from "../sources/album.ts";
import type { CitationAspect } from "@/generated/prisma/client";
import type { DateRangeParts } from "@/lib/people/appearances";
import { idsIn, listWords, whereIn, type Check, type RuleDb, type Scope, type Violation } from "./types.ts";

/** The save rules (`SAVE_RULES`) on places, notes, sources, entity rows, citations and dates: 2, 19, 20, 22, 24, 25 and 26. */

/** "LINEUP_ENTRY" → "lineupEntry": the entity's relation to its record, and the record's delegate. */
function relationOf(kind: string): string {
  return kind.toLowerCase().replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

/**
 * Rule 2 in stored data: every entity row has the record of its own kind. A record whose entity
 * row has another kind leaves that row without its record, so one query per kind finds both.
 * The save writes the two together, so this runs in the report only.
 */
export const entityKinds: Check = async (db) => {
  const kinds = await db.entity.groupBy({ by: ["kind"] });
  const out: Violation[] = [];
  for (const { kind } of kinds) {
    const lonely = await db.entity.findMany({ where: { kind, [relationOf(kind)]: { is: null } }, select: { id: true } });
    for (const entity of lonely) {
      out.push({ rule: 2, record: `Entity ${entity.id}`, message: `Entity ${entity.id} is of kind ${kind} but has no ${relationOf(kind)} record of that ID.` });
    }
  }
  return out;
};

/**
 * The parent of each place, read whole through the save's own `db` (the tree is small). Never the
 * cached tree of the places module: the save must see its own writes.
 */
async function parents(db: RuleDb): Promise<Map<number, number | null>> {
  return new Map((await db.place.findMany({ select: { id: true, parentId: true } })).map((place) => [place.id, place.parentId]));
}

/** Rule 19 (items 36, 81): no place sits inside itself at any depth, and a place keeps a name. */
export const placeTree: Check = async (db, scope) => {
  const ids = idsIn(scope, "Place");
  const up = await parents(db);
  const out: Violation[] = [];
  for (const id of ids === "all" ? up.keys() : ids) {
    // The walk stops at a loop; the place sits inside itself when the loop comes back to it.
    const chain = chainOf(up, id);
    if (chain.loop === id) {
      out.push({ rule: 19, record: `Place ${id}`, message: `Place ${id} sits inside itself (through places ${listWords([...chain.ids, id])}): choose another place around it.` });
    }
  }
  const nameless = await db.place.findMany({ where: { ...whereIn("id", ids), names: { none: {} } }, select: { id: true } });
  for (const place of nameless) out.push({ rule: 19, record: `Place ${place.id}`, message: `Place ${place.id} has no name: a place keeps at least one name.` });
  // Item 194: the main name is one of the place's own names. The key is deferred, so a name that is gone shows here first.
  const marked = await db.place.findMany({ where: { ...whereIn("id", ids), mainNameId: { not: null } }, select: { id: true, mainNameId: true, mainName: { select: { placeId: true, name: true } } } });
  for (const place of marked) {
    if (place.mainName?.placeId === place.id) continue;
    const which = place.mainName ? `the name "${place.mainName.name}" of place ${place.mainName.placeId}` : `name ${place.mainNameId}, which does not exist`;
    out.push({ rule: 19, record: `Place ${place.id}`, message: `Place ${place.id} has ${which} as its main name: choose one of its own names.` });
  }
  return out;
};

/** Rule 20 (item 103): a note is attached to at least one record. */
export const noteAttached: Check = async (db, scope) => {
  const notes = await db.note.findMany({ where: { ...whereIn("id", idsIn(scope, "Note")), attachments: { none: {} } }, select: { id: true } });
  return notes.map((note) => ({ rule: 20, record: `Note ${note.id}`, message: `Note ${note.id} is attached to no record: attach it to one, or delete it.` }));
};

/** Rule 24 (item 42 a): a citation's aspect fits the kind of record it cites. */
export const citationAspect: Check = async (db, scope) => {
  const ids = idsIn(scope, "Citation", "edited");
  const aspects = Object.keys(ASPECT_KINDS) as CitationAspect[];
  const rows = await db.citation.findMany({ where: { ...whereIn("id", ids), aspect: { in: aspects } }, select: { id: true, aspect: true, entity: { select: { id: true, kind: true } } } });
  const out: Violation[] = [];
  for (const row of rows) {
    const refusal = aspectRefusal(row.aspect, row.entity.kind);
    if (refusal) out.push({ rule: 24, record: `Citation ${row.id}`, message: `Citation ${row.id} of record ${row.entity.id}: ${refusal} Choose another aspect or record.` });
  }
  return out;
};

/**
 * The record types with their own date range (`date*` to `dateEnd*`), each with its Prisma
 * delegate. `tests/db/save-rules.test.ts` checks the list against the schema, so a new type with
 * a range cannot be missed.
 */
export const DATE_RANGE_TYPES = {
  Show: "show",
  LineupEntry: "lineupEntry",
  Period: "period",
  Work: "work",
  Version: "version",
  Source: "source",
  Reference: "reference",
} as const;

const RANGE_FIELDS = { id: true, dateYear: true, dateMonth: true, dateDay: true, dateEndYear: true, dateEndMonth: true, dateEndDay: true } as const;

type RangeRow = DateRangeParts & { id: number; orderOnDate?: number | null };

/**
 * The dated records a rule reads, type by type: the records the save wrote (never one an edit
 * only points at, so a stored oddity blocks only a save that writes it), or every one for the
 * report. `where` narrows the rows of each type; `extra` adds fields of one type to the read.
 */
async function datedRows(db: RuleDb, scope: Scope, where: (type: string) => object, extra: Partial<Record<string, object>> = {}): Promise<Array<[string, RangeRow[]]>> {
  const out: Array<[string, RangeRow[]]> = [];
  for (const [type, delegate] of Object.entries(DATE_RANGE_TYPES)) {
    const ids = idsIn(scope, type, "edited");
    if (ids !== "all" && ids.length === 0) continue;
    const table = db[delegate] as unknown as { findMany(args: object): Promise<RangeRow[]> };
    out.push([type, await table.findMany({ where: { ...whereIn("id", ids), ...where(type) }, select: { ...RANGE_FIELDS, ...extra[type] } })]);
  }
  return out;
}

/**
 * Rule 25 (HSA-338): a record's date range ends after its whole start is over (`endFollowsStart`).
 * A one-day range, an end before the start, or "1980 to 1980-06" is refused; a range with no end
 * is no range.
 */
export const dateRangeOrder: Check = async (db, scope) => {
  const out: Violation[] = [];
  for (const [type, rows] of await datedRows(db, scope, () => ({ dateYear: { not: null }, dateEndYear: { not: null } }))) {
    for (const row of rows) {
      if (endFollowsStart(datePartsOf(row), endDatePartsOf(row))) continue;
      out.push({
        rule: 25,
        record: `${type} ${row.id}`,
        message: `${type} ${row.id} has a date range whose end does not come after its start: give an end after the whole start, or clear the end.`,
      });
    }
  }
  return out;
};

/**
 * The report reads only rows with a date part set, or a show's order on the date: a row with
 * neither has nothing to check. A save reads every record it wrote.
 */
function hasDate(type: string): object {
  const fields = ["dateYear", "dateMonth", "dateDay", "dateEndYear", "dateEndMonth", "dateEndDay", ...(type === "Show" ? ["orderOnDate"] : [])];
  return { OR: fields.map((field) => ({ [field]: { not: null } })) };
}

/**
 * Rule 26 (HSA-344): a record's date is a real date, as the editors' date boxes check it
 * (`dateSpanProblem`, `orderOnDateProblem`): a real calendar day, a month only with a year, a day
 * only with a month, a year from 1, and a show's order on the date from 1. An end with no start is allowed.
 */
export const dateValidity: Check = async (db, scope) => {
  const out: Violation[] = [];
  const dated = await datedRows(db, scope, (type) => (scope === "all" ? hasDate(type) : {}), { Show: { orderOnDate: true } });
  for (const [type, rows] of dated) {
    for (const row of rows) {
      const record = `${type} ${row.id}`;
      const date = dateSpanProblem(datePartsOf(row), endDatePartsOf(row));
      if (date) out.push({ rule: 26, record, message: `${record} has ${date.side === "start" ? "a date" : "a range end"} that does not exist. ${date.words}` });
      const order = orderOnDateProblem(row.orderOnDate ?? null);
      if (order) out.push({ rule: 26, record, message: `${record} has an order on the date that is not allowed. ${order}` });
    }
  }
  return out;
};

/** The fields of a linked source that Zotero gives (items 108, 205). The site owns the title. Its creators are not written by the save. */
const ZOTERO_FIELDS = ["dateYear", "dateMonth", "dateDay", "dateEndYear", "dateEndMonth", "dateEndDay", "dateAsWritten", "dateCertainty"];

/**
 * Item 208: only an album has a page, so a slug is typed for an album only. The kind is the one the
 * update sends, else the stored one. Null when the update types no slug.
 * An undo is not checked: it may put back a slug that a source had before this rule.
 */
export async function sourceSlugRefusal(tx: RuleDb, type: string, id: number, values: Record<string, unknown>): Promise<string | null> {
  if (type !== "Source" || typeof values.slug !== "string") return null;
  const kindId = "sourceKindId" in values ? values.sourceKindId : (await tx.source.findUnique({ where: { id }, select: { sourceKindId: true } }))?.sourceKindId;
  const kind = typeof kindId === "number" ? await tx.sourceKind.findUnique({ where: { id: kindId }, select: { name: true } }) : null;
  return isAlbumKind(kind?.name) ? null : "Only an album has a slug: no other source has a page. Leave the slug out.";
}

/**
 * Rule 22 (items 108, 205): a source linked to Zotero keeps its date as Zotero gave it. Its title is
 * the site's own and may change. An
 * edit-level check: the save calls it with the stored row and the values to write. Null when the
 * edit may go ahead.
 */
export function linkedSourceRefusal(type: string, before: Record<string, unknown> | null, values: Record<string, unknown>): string | null {
  if (type !== "Source" || before?.zoteroKey == null) return null;
  const changed = ZOTERO_FIELDS.filter((field) => field in values);
  if (changed.length === 0) return null;
  return `this source is linked to Zotero, so its date is read-only (${changed.join(", ")}). Change them in Zotero.`;
}

/** The characters of a Zotero item key: the digits 2 to 9 and the capital letters without O. */
const ZOTERO_KEY_FORM = /^[23456789ABCDEFGHIJKLMNPQRSTUVWXYZ]{8}$/;

/** Why a value is not a Zotero key, or null. The server does not call Zotero, so it checks the form only. */
export function zoteroKeyProblem(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || !ZOTERO_KEY_FORM.test(value)) {
    return "A Zotero key is 8 characters: the digits 2 to 9 and the capital letters A to Z without O.";
  }
  return null;
}

/**
 * A Zotero key that another source holds (item 184). Null when the source may take the key. The
 * message names the holder. `ownId` is the source being changed; a new source has none.
 */
export async function zoteroKeyTakenRefusal(db: RuleDb, type: string, ownId: number | undefined, values: Record<string, unknown>): Promise<string | null> {
  if (type !== "Source" || typeof values.zoteroKey !== "string") return null;
  const holder = await db.source.findFirst({
    where: { zoteroKey: values.zoteroKey, ...(ownId === undefined ? {} : { id: { not: ownId } }) },
    select: { id: true, key: true, title: true },
  });
  return holder ? `Source ${holder.id} ("${holder.title}", key ${holder.key}) already holds the Zotero key ${values.zoteroKey}. Use that source, or give this one another key.` : null;
}

/**
 * Rule 22 for a merge of sources: a merge moves the loser's creators to the survivor, so it adds
 * creators to the survivor and takes them from the loser. Refused when either source is linked
 * to Zotero and the loser has creators. Null when the merge may go ahead.
 */
export async function linkedMergeRefusal(db: RuleDb, type: string, loserId: number, survivorId: number): Promise<string | null> {
  if (type !== "Source") return null;
  if ((await db.sourceCreator.count({ where: { sourceId: loserId } })) === 0) return null;
  const linked = await db.source.findFirst({ where: { id: { in: [loserId, survivorId] }, zoteroKey: { not: null } }, select: { id: true } });
  return linked ? `Source ${linked.id} is linked to Zotero, so its creators are read-only. A merge would move the creators of source ${loserId} to source ${survivorId}. Change them in Zotero first.` : null;
}

/**
 * Rule 22 for a source's creators (item 108): the save never adds, changes or removes a creator of
 * a source linked to Zotero, by the admin or by an agent. The save checks the values of a create,
 * the stored row of a delete, and both for an update (`rows`). Null when the edit may go ahead. A source the same call deletes, or an undo
 * brings back (`sameCall`), takes its creators with it: they are no change of a live source.
 */
export async function linkedCreatorRefusal(db: RuleDb, type: string, rows: Array<Record<string, unknown> | null>, sameCall: ReadonlySet<number> = new Set()): Promise<string | null> {
  if (type !== "SourceCreator") return null;
  const sourceIds = rows.map((row) => row?.sourceId).filter((id): id is number => typeof id === "number" && !sameCall.has(id));
  if (sourceIds.length === 0) return null;
  const linked = await db.source.findFirst({ where: { id: { in: sourceIds }, zoteroKey: { not: null } }, select: { id: true } });
  return linked ? `Source ${linked.id} is linked to Zotero, so its creators are read-only. Change them in Zotero.` : null;
}
