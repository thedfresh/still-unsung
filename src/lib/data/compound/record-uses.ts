import { modelInfo } from "@/lib/content-access";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { describeTarget } from "@/lib/data/shows/review-map";
import { TARGET_SELECT } from "@/lib/data/shows/review-queries";
import { recordInUseWords, type BlockGroup } from "@/lib/data/wording/record-delete";
import { HUNTER_DELETE_WORDS, isHunterKey } from "@/lib/people/hunter";
import { PARTS, type Part, type Root } from "./parts";
import { referrersOf } from "./referrers";

/**
 * What blocks the delete of a catalogue record with its parts (HSA-402): a work, a person, a band,
 * a place or a source. The walk of the parts (`collectParts`) takes what hangs from the record. A
 * record outside the walk that still points at the record or at one of its parts blocks it: a row
 * that plays the work, a show at the place, a citation that cites the source, a change that has the
 * person as its evidence. A mention on another record that names it blocks too, as for a show
 * (rule 36): the walk would delete the mention, and the other record would lose it without a word.
 * Robert Hunter's person record never goes. `expandEdits` runs `recordInUseRefusal` on every such
 * delete, so the admin and the MCP tools refuse in the same words; the admin's review lists the
 * same groups with links.
 */

/** The record types the admin deletes with their parts from their editor. */
export const DELETE_WITH_PARTS_TYPES: readonly string[] = ["Work", "Person", "Band", "Place", "Source"];

export const deletesFromEditor = (type: string): boolean => DELETE_WITH_PARTS_TYPES.includes(type);

const keyOf = (type: string, id: number) => `${type}:${id}`;

/** The links the walk always takes with their owner: a part's own field, and what is attached to a record. */
export function alwaysGone(type: string, model: string, field: string): boolean {
  if ((PARTS[type] ?? []).some(([m, f]) => m === model && f === field)) return true;
  return (model === "Citation" || model === "NoteAttachment" || model === "ExternalId") && field === "entityId" || (model === "Reference" && field === "fromId");
}

/**
 * Where a blocking row is, by its model: the field of the record that says it, in order. A model
 * not listed reads as itself (`describeTarget` names it and links it), and a saved change by its
 * own ID. A row with no name of its own reads by its row, its show, its work or the record it is on.
 */
const PLACE_OF: Readonly<Record<string, readonly string[]>> = {
  PortionEntry: ["segmentId"],
  SegmentVariant: ["segmentId"],
  Rendition: ["segmentId"],
  Appearance: ["segmentId"],
  BillEntry: ["showId"],
  Recording: ["showId"],
  WorkSinger: ["workId"],
  Credit: ["workId", "versionId", "passageId"],
  SuitePart: ["suiteWorkId", "partWorkId"],
  SourceWork: ["workId", "sourceId"],
  SourceCreator: ["sourceId"],
  Citation: ["entityId"],
  Reference: ["fromId"],
};

/**
 * How a blocking row of a model is placed: the fields that say where it is, "self" when it reads
 * as itself, "change" for a saved change; null when no way is known (a test fails on it, so no
 * blocker can read "Model #id").
 */
export function placeOf(model: string): readonly string[] | "self" | "change" | null {
  if (model === "Changeset") return "change";
  const fields = PLACE_OF[model];
  if (fields) return fields.filter((f) => f in modelInfo(model).fields);
  return modelInfo(model).entityKind ? "self" : null;
}

interface Blocker {
  model: string;
  id: number;
  link: string;
  /** The record it points at. */
  target: string;
  /** The entity whose name says where it is; null for a saved change. */
  at: number | null;
}

/** What the same call does outside the walk: it may delete other records, and move pointers off the record. */
export interface SameCall {
  /** Records the same call deletes. They do not block, and a mention made on them does not either. */
  deleted?: readonly Root[];
  /** Records the same call updates, with the fields it sets: an update blocks no more only if it moves the pointer off the record. */
  updates?: ReadonlyArray<Root & { fields?: unknown }>;
}

/** A name and the admin page of a record. */
export interface Named {
  name: string;
  href: string | null;
}

/** The name and admin page of each entity, as `describeTarget` reads them. One query. */
export async function namesOf(tx: Tx, ids: readonly number[], depth = 0): Promise<Map<number, Named>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const entities = await tx.entity.findMany({ where: { id: { in: unique } }, select: TARGET_SELECT });
  const named = new Map(entities.map((e) => [e.id, describeTarget(e)]));
  // A mention reads through the record it is on: "Mention on work "…"" (one more query, only for mentions).
  const mentions = entities.filter((e) => e.reference && depth < 3);
  if (mentions.length > 0) {
    const on = await namesOf(tx, mentions.map((e) => e.reference!.fromId), depth + 1);
    for (const e of mentions) {
      const from = on.get(e.reference!.fromId);
      if (from) named.set(e.id, { name: `Mention on ${from.name}`, href: from.href });
    }
  }
  return named;
}

/**
 * The records outside `gone` that point at the root or at one of its parts, in groups by link and
 * target, each named by where it is, with its admin page. `gone` is every record the delete takes,
 * the root too. `same` names what the same call does first (an agent moves the rows to another
 * work, then deletes the work): a record it deletes does not block, and a record it updates does
 * not block only if the update moves the pointer off the record. A fixed number of queries for each
 * type of part.
 */
export async function recordUses(tx: Tx, root: Root, gone: readonly Pick<Part, "type" | "id">[], same: SameCall = {}): Promise<BlockGroup[]> {
  const goneKeys = new Set(gone.map((p) => keyOf(p.type, p.id)));
  const deletedKeys = new Set((same.deleted ?? []).map((p) => keyOf(p.type, p.id)));
  const updates = new Map((same.updates ?? []).map((u) => [keyOf(u.type, u.id), u.fields && typeof u.fields === "object" ? (u.fields as Record<string, unknown>) : {}]));
  const goneEntities = [...gone, ...(same.deleted ?? [])].filter((p) => modelInfo(p.type).entityKind).map((p) => p.id);
  const byType = new Map<string, number[]>();
  // The root first: a record that blocks through the root and through a part counts under the root.
  for (const p of [{ type: root.type, id: root.id }, ...gone]) {
    if (!byType.has(p.type)) byType.set(p.type, []);
    const ids = byType.get(p.type)!;
    if (!ids.includes(p.id)) ids.push(p.id);
  }
  const seen = new Set<string>();
  const blockers: Blocker[] = [];
  for (const [type, ids] of byType) {
    for (const [model, fields] of referrersOf(type)) {
      for (const field of fields) {
        if (alwaysGone(type, model, field)) continue;
        const info = modelInfo(model);
        const place = placeOf(model);
        const where = Array.isArray(place) ? place : [];
        const select = Object.fromEntries(["id", field, ...where].map((f) => [f, true]));
        // A mention is a part of both ends: it blocks when the record it is on stays.
        const mention = model === "Reference" && field === "toId";
        const extra = mention ? { fromId: { notIn: goneEntities } } : {};
        const rows = await delegateOf(tx, model).findMany({ where: { [field]: { in: ids }, ...extra }, select, orderBy: { id: "asc" } });
        for (const row of rows) {
          const id = row.id as number;
          const key = keyOf(model, id);
          if (seen.has(key) || deletedKeys.has(key) || (!mention && goneKeys.has(key))) continue;
          // An update in the same call that moves the pointer off the record ends the block.
          const set = updates.get(key);
          if (set && field in set && !ids.includes(set[field] as number)) continue;
          seen.add(key);
          const targetId = row[field] as number;
          const at = place === "change" ? null : where.map((f) => row[f] as number | null).find((v) => typeof v === "number") ?? (info.entityKind ? id : null);
          blockers.push({ model, id, link: `${model}.${field}`, target: targetId === root.id && type === root.type ? "it" : keyOf(type, targetId), at });
        }
      }
    }
  }
  return groupBlockers(tx, blockers);
}

/** Name each target and each place, then group by link and target, in the order found. Two queries. */
async function groupBlockers(tx: Tx, blockers: Blocker[]): Promise<BlockGroup[]> {
  if (blockers.length === 0) return [];
  const targetIds = blockers.map((b) => b.target).filter((t) => t !== "it").map((t) => Number(t.split(":")[1]));
  const named = await namesOf(tx, [...targetIds, ...blockers.map((b) => b.at).filter((v): v is number => v !== null)]);
  const groups = new Map<string, BlockGroup>();
  for (const b of blockers) {
    const target = b.target === "it" ? "it" : (named.get(Number(b.target.split(":")[1]))?.name ?? b.target);
    const place = b.at === null ? { name: `change ${b.id}`, href: `/admin/changes#change-${b.id}` } : (named.get(b.at) ?? { name: `${b.model} ${b.id}`, href: null });
    const key = `${b.link}|${target}`;
    const group = groups.get(key) ?? { link: b.link, target, count: 0, places: [] };
    group.count += 1;
    // One place for each record that blocks: two rows in one show keep both links.
    group.places.push(place);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** The record as its delete names it: `work "Test Song"`. Null when it does not exist. One query. */
export async function recordDeleteName(tx: Tx, root: Root): Promise<string | null> {
  const found = await tx.entity.findUnique({ where: { id: root.id }, select: TARGET_SELECT });
  return found ? describeTarget(found).name : null;
}

/** True for Robert Hunter's person record. One query, for a person only. */
async function isHunter(tx: Tx, root: Root): Promise<boolean> {
  if (root.type !== "Person") return false;
  const person = await tx.person.findUnique({ where: { id: root.id }, select: { key: true } });
  return typeof person?.key === "string" && isHunterKey(person.key);
}

/** What stops a record's delete: Robert Hunter, or the records that point at it. Read once. */
export interface RecordBlocks {
  /** The refusal in words; null when the record can go. */
  refusal: string | null;
  /** The groups of records that block, each place linked. Empty for Hunter's record and when nothing blocks. */
  groups: BlockGroup[];
}

/**
 * Why a delete with parts of a catalogue record is refused (HSA-402): Robert Hunter first, then
 * every record outside the delete that points at it (`recordUses`), read once. `name` is the
 * record as its delete names it, when the caller has it already.
 */
export async function recordBlocks(tx: Tx, root: Root, gone: readonly Pick<Part, "type" | "id">[], same: SameCall = {}, name?: string): Promise<RecordBlocks> {
  if (await isHunter(tx, root)) return { refusal: HUNTER_DELETE_WORDS, groups: [] };
  const groups = await recordUses(tx, root, gone, same);
  if (groups.length === 0) return { refusal: null, groups };
  return { refusal: recordInUseWords(name ?? (await recordDeleteName(tx, root)) ?? `${root.type} ${root.id}`, groups), groups };
}

/** The refusal of `recordBlocks`, in words; null when the record can go. */
export async function recordInUseRefusal(tx: Tx, root: Root, gone: readonly Pick<Part, "type" | "id">[], same: SameCall = {}): Promise<string | null> {
  return (await recordBlocks(tx, root, gone, same)).refusal;
}
