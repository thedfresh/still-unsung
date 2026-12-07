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
function alwaysGone(type: string, model: string, field: string): boolean {
  if ((PARTS[type] ?? []).some(([m, f]) => m === model && f === field)) return true;
  return (model === "Citation" || model === "NoteAttachment" || model === "ExternalId") && field === "entityId" || (model === "Reference" && field === "fromId");
}

/** The field of a blocking row that says where it is: its row, its show, its source, the record it is on. */
const WHERE_FIELDS = ["segmentId", "showId", "entityId", "fromId", "sourceId"] as const;

interface Blocker {
  model: string;
  id: number;
  link: string;
  /** The record it points at. */
  target: string;
  /** The entity whose name says where it is; null for a saved change. */
  at: number | null;
}

/**
 * The records outside `gone` that point at the root or at one of its parts, in groups by link and
 * target, each named by where it is, with its admin page. `gone` is every record the delete takes,
 * the root too. `keep` names records the same call changes first (an agent moves the rows to
 * another work, then deletes the work): they do not block. A fixed number of queries for each
 * type of part.
 */
export async function recordUses(tx: Tx, root: Root, gone: readonly Pick<Part, "type" | "id">[], keep: readonly Root[] = []): Promise<BlockGroup[]> {
  const goneKeys = new Set(gone.map((p) => keyOf(p.type, p.id)));
  const keptKeys = new Set(keep.map((p) => keyOf(p.type, p.id)));
  const goneEntities = gone.filter((p) => modelInfo(p.type).entityKind).map((p) => p.id);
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
        const where = WHERE_FIELDS.filter((f) => f in info.fields);
        const select = Object.fromEntries(["id", field, ...where].map((f) => [f, true]));
        // A mention is a part of both ends: it blocks when the record it is on stays.
        const mention = model === "Reference" && field === "toId";
        const extra = mention ? { fromId: { notIn: goneEntities } } : {};
        const rows = await delegateOf(tx, model).findMany({ where: { [field]: { in: ids }, ...extra }, select, orderBy: { id: "asc" } });
        for (const row of rows) {
          const id = row.id as number;
          const key = keyOf(model, id);
          if (seen.has(key) || keptKeys.has(key) || (!mention && goneKeys.has(key))) continue;
          seen.add(key);
          const targetId = row[field] as number;
          const at = model === "Changeset" ? null : where.map((f) => row[f] as number | null).find((v) => typeof v === "number") ?? (info.entityKind ? id : null);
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
  const targetIds = [...new Set(blockers.map((b) => b.target).filter((t) => t !== "it").map((t) => Number(t.split(":")[1])))];
  const atIds = [...new Set(blockers.map((b) => b.at).filter((v): v is number => v !== null))];
  const entities = await tx.entity.findMany({ where: { id: { in: [...new Set([...targetIds, ...atIds])] } }, select: TARGET_SELECT });
  const named = new Map(entities.map((e) => [e.id, describeTarget(e)]));
  const groups = new Map<string, BlockGroup>();
  for (const b of blockers) {
    const target = b.target === "it" ? "it" : (named.get(Number(b.target.split(":")[1]))?.name ?? b.target);
    const place = b.at === null ? { name: `change ${b.id}`, href: `/admin/changes#change-${b.id}` } : (named.get(b.at) ?? { name: `${b.model} ${b.id}`, href: null });
    const key = `${b.link}|${target}`;
    const group = groups.get(key) ?? { link: b.link, target, count: 0, places: [] };
    group.count += 1;
    if (!group.places.some((p) => p.name === place.name)) group.places.push(place);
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

/**
 * Why a delete with parts of a catalogue record is refused, in words; null when it can go. Robert
 * Hunter first, then every record outside the delete that points at it (`recordUses`).
 */
export async function recordInUseRefusal(tx: Tx, root: Root, gone: readonly Pick<Part, "type" | "id">[], keep: readonly Root[] = []): Promise<string | null> {
  if (await isHunter(tx, root)) return HUNTER_DELETE_WORDS;
  const groups = await recordUses(tx, root, gone, keep);
  if (groups.length === 0) return null;
  return recordInUseWords((await recordDeleteName(tx, root)) ?? `${root.type} ${root.id}`, groups);
}
