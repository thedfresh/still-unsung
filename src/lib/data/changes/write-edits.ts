import { AppError } from "@/lib/errors";
import { withType, type Row } from "@/lib/changes/labels";
import { countList } from "@/lib/changes/readout";
import { isList, isUpdatable, modelInfo, usesEntityPublicFlag } from "@/lib/content-access";
import type { FieldValue, ParsedEdit } from "@/lib/validation/content";
import { baseSlugOf, followSlug, takenFor } from "@/lib/data/addresses/follow";
import { forwardToSurvivor, keepOldPath } from "@/lib/data/addresses/keep-old";
import { fillRecordKey } from "@/lib/data/addresses/record-key";
import { followsSlugRule, slugMayBeTyped, type SlugKind } from "@/lib/data/addresses/slugs";
import { FollowedSlugs } from "@/lib/data/changes/followed-slugs";
import { placeSegment } from "@/lib/data/changes/placement";
import { clearTalkParts } from "@/lib/data/changes/talk-parts";
import { readDerived, syncBacklinks, type DerivedLinks } from "@/lib/data/changes/derived";
import { changesName, rescanAfterRename } from "@/lib/data/compound/rename-links";
import { checkRules } from "@/lib/data/rules";
import { checkOrderKeysNow } from "@/lib/data/order/order-keys";
import { withoutOldBreaks } from "@/lib/data/changes/old-breaks";
import { databaseWords } from "@/lib/data/rules/database-words";
import { passageInUseRefusal, variantInUseRefusal, variantMoves } from "@/lib/data/rules/lyrics-rules";
import { evidenceRefusal, findAttached } from "@/lib/data/changes/attached";
import { linkedCreatorRefusal, linkedSourceRefusal, sourceSlugRefusal, zoteroKeyTakenRefusal } from "@/lib/data/rules/record-rules";
import { saveScope } from "@/lib/data/rules/save-scope";
import { fillShowDefaults } from "@/lib/data/rules/show-rules";
import { HUNTER_DELETE_WORDS, HUNTER_KEY, isHunterKey } from "@/lib/people/hunter";
import { repointDetailRows } from "@/lib/data/compound/detail-rows";
import { checkMerge } from "@/lib/data/compound/merge";
import { clearDisplayVersions } from "@/lib/data/compound/display-version";
import { clearedPointers, clearMainNames } from "@/lib/data/compound/main-name-pointer";
import { referrersOf } from "@/lib/data/compound/referrers";
import { delegateOf, labelRow, readRow, type Tx } from "@/lib/data/changes/rows";

export interface AppliedItem {
  index: number;
  op: "create" | "update" | "delete";
  type: string;
  id: number;
  expectedRev: number | null;
  before: Row | null;
  /** Null for a delete: the record is gone. */
  after: Row | null;
  /** For a delete: the addresses and backlinks the database drops, kept so an undo can rebuild them. */
  derived?: DerivedLinks;
}

/** A record that changed since the agent read it: both versions are kept to show the user. */
export interface VersionConflict {
  index: number;
  type: string;
  id: number;
  expectedRev: number;
  /** Null when the record no longer exists. */
  current: Row | null;
  proposed: Record<string, unknown>;
}

/** Thrown to stop a write and roll it back when a version check fails. */
export class ConflictAbort extends Error {
  constructor(readonly conflicts: VersionConflict[]) {
    super("The record changed since it was read.");
  }
}

/** A `{ ref }` is an object whose only key is `ref`, on a field that points at another record. A JSON column is never one. */
function isRef(type: string, name: string, value: FieldValue): value is { ref: string } {
  if (!modelInfo(type).fields[name]?.fk) return false;
  if (value === null || typeof value !== "object" || value instanceof Date || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === "ref" && typeof (value as { ref: unknown }).ref === "string";
}

/** Replace each `{ ref }` with the ID of the new record it names. */
function resolveRefs(type: string, fields: Record<string, FieldValue>, refIds: Map<string, number>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(fields)) out[name] = isRef(type, name, value) ? refIds.get(value.ref) : value;
  return out;
}

const VALUE_FIELDS = ["name", "label", "title", "value", "slug"] as const;

/** The text that names a new list value, for the "already exists" message. */
function listValueName(edit: ParsedEdit): string | null {
  for (const field of VALUE_FIELDS) {
    const value = edit.fields[field];
    if (typeof value === "string" && value !== "") return value;
  }
  return null;
}

/** Turn a database error into a fixed, safe message that names the edit. */
export function mapDbError(err: unknown, index: number, edit: ParsedEdit): unknown {
  const code = typeof err === "object" && err !== null && "code" in err ? (err as { code: unknown }).code : null;
  const words = databaseWords(err);
  if (words !== null) return new AppError("invalid_input", `Edit ${index}: ${words}`);
  if (code === "P2002") {
    const name = isList(edit.type) ? listValueName(edit) : null;
    if (name !== null) return new AppError("conflict", `Edit ${index}: ${edit.type} "${name}" already exists. Use its ID instead of making it again.`);
    return new AppError("conflict", `Edit ${index}: a value that must be unique is already taken.`);
  }
  if (code === "P2003" && edit.op === "delete") {
    return new AppError("conflict", `Edit ${index}: ${edit.type} ${edit.id} cannot be deleted. Another record started to point at it. Make a new preview.`);
  }
  if (code === "P2003") return new AppError("invalid_input", `Edit ${index}: a record it points at does not exist.`);
  if (code === "P2025") return new AppError("not_found", `Edit ${index}: the record does not exist.`);
  return err;
}

/** Tell the agent about list values that do not exist. Only the admin adds list values. */
export async function findMissingListValues(tx: Tx, edits: ParsedEdit[]): Promise<string[]> {
  const warnings: string[] = [];
  for (const [index, edit] of edits.entries()) {
    for (const [name, value] of Object.entries(edit.fields)) {
      const target = modelInfo(edit.type).fields[name]?.fk;
      if (!target || !isList(target) || typeof value !== "number") continue;
      const found = await delegateOf(tx, target).findUnique({ where: { id: value }, select: { id: true } });
      if (!found) {
        warnings.push(`Edit ${index}: ${target} ${value} does not exist. Use an ID that exists, or make the value in the same call with op "create" and a ref.`);
      }
    }
  }
  return warnings;
}

/** Compare every version the agent read with the stored one. Writes nothing. */
export async function findConflicts(tx: Tx, edits: ParsedEdit[]): Promise<VersionConflict[]> {
  const conflicts: VersionConflict[] = [];
  for (const [index, edit] of edits.entries()) {
    if (edit.op === "create" || edit.id === undefined || edit.rev === undefined) continue;
    const current = await readRow(tx, edit.type, edit.id);
    if (!current || current.rev !== edit.rev) {
      conflicts.push({ index, type: edit.type, id: edit.id, expectedRev: edit.rev, current, proposed: edit.fields });
    }
  }
  return conflicts;
}

/**
 * Robert Hunter's key never changes, and no other person takes it: the counting rules and the
 * import find him by it (`src/lib/people/hunter.ts`). Every path refuses it: admin, agent and undo.
 */
function checkHunterKey(index: number, before: Row | null, values: Record<string, unknown>): void {
  if (!("key" in values) || before === null) return;
  const was = String(before.key);
  const now = String(values.key);
  if (was === now) return;
  if (isHunterKey(was) || isHunterKey(now)) {
    throw new AppError("invalid_input", `Edit ${index}: the key "${HUNTER_KEY}" is Robert Hunter's and cannot change or move to another person. The counting rules and the import find him by it.`);
  }
}

async function createRecord(tx: Tx, index: number, edit: ParsedEdit, values: Record<string, unknown>, same: SameCall): Promise<AppliedItem> {
  const linked = (await zoteroKeyTakenRefusal(tx, edit.type, undefined, values)) ?? (await linkedCreatorRefusal(tx, edit.type, [values], same.restoredSources));
  if (linked) throw new AppError("invalid_input", `Edit ${index}: ${linked}`);
  const info = modelInfo(edit.type);
  const entityFlag = usesEntityPublicFlag(edit.type);
  const { isPublic, pageText, ...others } = values;
  const data: Record<string, unknown> = entityFlag ? { ...others } : { ...values };
  if (edit.id !== undefined) data.id = edit.id;
  if (info.entityKind) {
    // An undo brings a deleted record back with its old ID (item 130); a plain create takes a new one.
    const entity = await tx.entity.create({
      data: {
        ...(edit.id === undefined ? {} : { id: edit.id }),
        kind: info.entityKind as "SHOW",
        isPublic: typeof isPublic === "boolean" ? isPublic : true,
        // An empty page text is stored as none.
        ...(entityFlag && typeof pageText === "string" && pageText !== "" ? { pageText } : {}),
      },
    });
    data.id = entity.id;
  }
  const created = await delegateOf(tx, edit.type).create({ data });
  const id = created.id as number;
  // Rule 8: a new record gets its slug by its rule. Only an undo names a slug: it brings the old one back.
  if (followsSlugRule(edit.type) && !("slug" in values)) await followSlug(tx, edit.type, id, undefined);
  const after = (await readRow(tx, edit.type, id)) ?? JSON.parse(JSON.stringify(created));
  await syncBacklinks(tx, edit.type, after, "pageText" in values);
  return { index, op: "create", type: edit.type, id, expectedRev: null, before: null, after };
}

async function updateRecord(tx: Tx, index: number, edit: ParsedEdit, values: Record<string, unknown>, undo: boolean): Promise<AppliedItem> {
  const id = edit.id as number;
  const before = await readRow(tx, edit.type, id);
  const linked = linkedSourceRefusal(edit.type, before, values) ?? (await zoteroKeyTakenRefusal(tx, edit.type, id, values)) ?? (await linkedCreatorRefusal(tx, edit.type, [before, values])) ?? (undo ? null : await sourceSlugRefusal(tx, edit.type, id, values));
  if (linked) throw new AppError("invalid_input", `Edit ${index}: ${linked}`);
  if (edit.type === "Person") checkHunterKey(index, before, values);
  const entityFlag = usesEntityPublicFlag(edit.type);
  const { isPublic, pageText, ...others } = values;
  const columns = entityFlag ? others : values;
  // A typed slug (item 175) must be free: no other record has it, and it is no other record's old address.
  if (typeof values.slug === "string" && slugMayBeTyped(edit.type) && values.slug !== before?.slug && (await takenFor(tx, edit.type as SlugKind, id)(values.slug))) {
    throw new AppError("invalid_input", `Edit ${index}: the slug "${values.slug}" is taken by another record, or is its old address.`, { [`edits.${index}.fields.slug`]: ["This slug is taken by another record, or is its old address."] });
  }
  const slugKind = followsSlugRule(edit.type) && !("slug" in values) ? edit.type : null;
  const baseBefore = slugKind ? await baseSlugOf(tx, slugKind, id) : undefined;
  const versioned = isUpdatable(edit.type);
  const result = await delegateOf(tx, edit.type).updateMany({
    where: { id, ...(versioned ? { rev: edit.rev } : {}) },
    data: versioned ? { ...columns, rev: { increment: 1 } } : columns,
  });
  if (result.count !== 1 || !before) throw new ConflictAbort([{ index, type: edit.type, id, expectedRev: edit.rev as number, current: before, proposed: edit.fields }]);
  if (entityFlag) {
    const entityData = {
      ...(typeof isPublic === "boolean" ? { isPublic } : {}),
      // An empty page text is stored as none.
      ...(pageText === null || typeof pageText === "string" ? { pageText: pageText === "" ? null : pageText } : {}),
    };
    if (Object.keys(entityData).length > 0) await tx.entity.update({ where: { id }, data: entityData });
  }
  // Rule 8: the slug follows the date and label, or the name, when they changed.
  if (slugKind) await followSlug(tx, slugKind, id, baseBefore);
  const after = (await readRow(tx, edit.type, id)) as Row;
  await syncBacklinks(tx, edit.type, after, "pageText" in values);
  await keepOldPath(tx, edit.type, id, before.slug, after.slug);
  return { index, op: "update", type: edit.type, id, expectedRev: edit.rev ?? null, before, after };
}

async function deleteRecord(tx: Tx, index: number, edit: ParsedEdit, same: SameCall): Promise<AppliedItem> {
  const id = edit.id as number;
  const before = await readRow(tx, edit.type, id);
  if (!before) throw new AppError("not_found", `Edit ${index}: ${edit.type} ${id} does not exist.`);
  // Robert Hunter's person record never goes, on any path (HSA-402).
  if (edit.type === "Person" && typeof before.key === "string" && isHunterKey(before.key)) throw new AppError("invalid_input", `Edit ${index}: ${HUNTER_DELETE_WORDS}`);
  // A linked source's creators go with the source when the same call deletes the source.
  const linked = await linkedCreatorRefusal(tx, edit.type, [before], same.deletedSources);
  if (linked) throw new AppError("invalid_input", `Edit ${index}: ${linked}`);
  if (edit.rev !== undefined && before.rev !== edit.rev) {
    throw new ConflictAbort([{ index, type: edit.type, id, expectedRev: edit.rev, current: before, proposed: {} }]);
  }
  const attached = await findAttached(tx, edit.type, id);
  const name = attached.counts.size > 0 || attached.evidence > 0 || attached.rows.length > 0 || attached.ticks.length > 0 ? withType(edit.type, await labelRow(tx, edit.type, before, true)) : "";
  if (attached.evidence > 0) throw new AppError("invalid_input", evidenceRefusal(index, name, attached.evidence));
  if (attached.rows.length > 0) throw new AppError("invalid_input", `Edit ${index}: ${passageInUseRefusal(name, attached.rows)}`);
  if (attached.ticks.length > 0) throw new AppError("invalid_input", `Edit ${index}: ${variantInUseRefusal(name, attached.ticks)}`);
  if (attached.counts.size > 0) {
    throw new AppError(
      "invalid_input",
      `Edit ${index}: ${name} cannot be deleted. It still has ${countList(attached.counts)} attached (${attached.examples.join(", ")}). Delete them or move them to another record first, in the same call.`,
    );
  }
  const forwarded = await forwardAddresses(tx, edit, before);
  // A work's display version, or a place's main name, was cleared before its rows went: an undo sets it back.
  const pointers = clearedPointers(edit.type, id, same);
  const derived = Object.keys(pointers).length === 0 ? forwarded : { addresses: [], backlinkNotes: [], backlinkGuidePages: [], ...forwarded, ...pointers };
  const result = await delegateOf(tx, edit.type).deleteMany({ where: { id, ...(edit.rev === undefined ? {} : { rev: edit.rev }) } });
  if (result.count !== 1) throw new ConflictAbort([{ index, type: edit.type, id, expectedRev: edit.rev ?? 0, current: await readRow(tx, edit.type, id), proposed: {} }]);
  if (modelInfo(edit.type).entityKind) await tx.entity.deleteMany({ where: { id } });
  return { index, op: "delete", type: edit.type, id, expectedRev: edit.rev ?? null, before, after: null, ...(derived ? { derived } : {}) };
}

/** What the same call does to sources: their creators may go, or come back, with them. */
interface SameCall {
  deletedSources: ReadonlySet<number>;
  restoredSources: ReadonlySet<number>;
  /** A deleted work and its display version, which the call cleared first (the versions go before the work). */
  displayVersions: Map<number, number>;
  /** A deleted place and its main name, which the call cleared first (the names go before the place). */
  mainNames: Map<number, number>;
}

/**
 * The addresses of a record that goes. A plain delete keeps its current path, so the path turns
 * into a 410. A merge points every address, and the current path, at the survivor. Both are read
 * as derived: an undo points them back.
 */
async function forwardAddresses(tx: Tx, edit: ParsedEdit, before: Row): Promise<DerivedLinks | null> {
  const id = edit.id as number;
  if (edit.mergeInto === undefined) {
    await keepOldPath(tx, edit.type, id, before.slug, null);
    return modelInfo(edit.type).entityKind ? await readDerived(tx, id) : null;
  }
  const links = await readDerived(tx, id);
  const { paths: addresses, made } = await forwardToSurvivor(tx, edit.type, id, before.slug, edit.mergeInto);
  return { addresses, ...(made ? { madeAddress: made } : {}), backlinkNotes: links?.backlinkNotes ?? [], backlinkGuidePages: links?.backlinkGuidePages ?? [], backlinkEntities: links?.backlinkEntities ?? [], mergedInto: edit.mergeInto, ...(links?.entityCreatedAt ? { entityCreatedAt: links.entityCreatedAt } : {}) };
}

type Indexed = Array<[number, ParsedEdit]>;

/**
 * Put the deletes in an order that works: a record goes after every other record of the call that
 * points at it, so the order the agent gave does not matter. With a loop, the order given stays.
 */
async function orderDeletes(tx: Tx, deletes: Indexed): Promise<Indexed> {
  const rows = await Promise.all(deletes.map(([, edit]) => readRow(tx, edit.type, edit.id as number)));
  /** True when delete `a` must run before delete `b`: the row of `a` points at the record of `b`. */
  const mustPrecede = (a: number, b: number) => {
    const fields = referrersOf(deletes[b][1].type).get(deletes[a][1].type) ?? [];
    return a !== b && rows[a] !== null && fields.some((field) => rows[a]?.[field] === deletes[b][1].id);
  };
  const done = new Set<number>();
  const ordered: Indexed = [];
  while (ordered.length < deletes.length) {
    const ready = deletes.findIndex((_, b) => !done.has(b) && deletes.every((__, a) => done.has(a) || !mustPrecede(a, b)));
    const pick = ready === -1 ? deletes.findIndex((_, b) => !done.has(b)) : ready;
    done.add(pick);
    ordered.push(deletes[pick]);
  }
  return ordered;
}

/**
 * Write the edits inside the open transaction. Creates and updates run in order; a new record can
 * point at an earlier new record. Deletes run last, so a call can move the attachments of a
 * record and then delete it. A delete waits for the deletes of the records that point at it, so
 * the order given does not matter. The caller rolls the transaction back for a preview and
 * commits it for an apply. An undo (`undo`) brings records back and checks the same rules, but
 * refuses only a break the undo makes: a break that the stored state (`stored`) already had is let through.
 */
export async function writeEdits(tx: Tx, edits: ParsedEdit[], { undo = false, stored = new Map<string, Row>() } = {}): Promise<AppliedItem[]> {
  const refIds = new Map<string, number>();
  const items: AppliedItem[] = [];
  // Slugs that follow other rows: a place's main name (item 194), a shared-title work's credits (item 188).
  const followers = [new FollowedSlugs("Place", "PlaceName", "placeId"), new FollowedSlugs("Work", "Credit", "workId")];
  const all: Indexed = [...edits.entries()];
  const idsOf = (op: ParsedEdit["op"]) => new Set(edits.filter((e) => e.op === op && e.type === "Source" && e.id !== undefined).map((e) => e.id as number));
  // An undo brings a source back with its creators: the creators come after the source is made.
  // A record that points at a row of its own that goes with it lets go first, so the deletes can run.
  const same: SameCall = { deletedSources: idsOf("delete"), restoredSources: undo ? idsOf("create") : new Set(), displayVersions: await clearDisplayVersions(tx, edits), mainNames: await clearMainNames(tx, edits) };
  const order = [...all.filter(([, e]) => e.op !== "delete"), ...(await orderDeletes(tx, all.filter(([, e]) => e.op === "delete")))];
  // A merge moves the detail rows of the loser before any record is updated: a show that keeps its
  // place name needs the name row at the survivor first. Each moved row is an item of the change,
  // listed once, after the updates and before the first delete, so an undo puts the rows back first.
  const moved = new Map<number, AppliedItem[]>();
  for (const [index, edit] of all) {
    if (edit.op !== "delete" || edit.mergeInto === undefined) continue;
    try {
      const before = await readRow(tx, edit.type, edit.id as number);
      if (before) await checkMerge(tx, index, edit, before);
      moved.set(index, await repointDetailRows(tx, index, edit.type, edit.id as number, edit.mergeInto));
    } catch (err) {
      throw mapDbError(err, index, edit);
    }
  }
  // The moved rows are listed once, before the first delete: a row that goes (a twin) is restored by
  // an undo before the rows that pointed at it move back.
  let movedListed = false;
  for (const [index, edit] of order) {
    try {
      if (edit.op === "delete") {
        for (const follower of followers) await follower.note(tx, index, edit, {});
        if (!movedListed) items.push(...[...moved.values()].flat());
        movedListed = true;
        items.push(await deleteRecord(tx, index, edit, same));
        continue;
      }
      const resolved = resolveRefs(edit.type, edit.fields, refIds);
      const placed = edit.placement ? await placeSegment(tx, index, edit.placement, resolved, refIds) : resolved;
      const filled = await fillShowDefaults(tx, edit.type, edit.op === "update" ? edit.id : undefined, placed, undo);
      // A talk segment keeps no extent or portion note; an undo restores exactly.
      const talk = undo ? filled : await clearTalkParts(tx, edit, filled);
      const values = edit.op === "create" ? await fillRecordKey(tx, edit.type, talk) : talk;
      for (const follower of followers) await follower.note(tx, index, edit, values);
      const item = edit.op === "create" ? await createRecord(tx, index, edit, values, same) : await updateRecord(tx, index, edit, values, undo);
      if (edit.ref !== undefined) refIds.set(edit.ref, item.id);
      items.push(item);
    } catch (err) {
      throw mapDbError(err, index, edit);
    }
  }
  // Rule 8: set those slugs again. An undo restores the slug it stored, so it never sets one: a
  // record that comes back keeps its own slug and its addresses.
  if (!undo) for (const follower of followers) await follower.follow(tx, items);
  // A rename and the rewrite of the wikilinks that name it are one call (HSA-433). An edit scans its
  // text when it is written, and the name it links may change later in the call (an undo puts the
  // texts back before the name). Scan the texts again, once, only for a call that renames or undoes.
  if (undo || changesName(items)) await rescanAfterRename(tx, items);
  // The save rules (`SAVE_RULES`), once, after every edit, on the records the call touched: one
  // call can set the order of each show of a date, or add a place and its first name.
  // An undo is checked like any save, but a break the restored state already had does not refuse it.
  const scope = saveScope(items);
  const found = await checkRules(tx, scope);
  const ruleBreaks = undo ? await withoutOldBreaks(tx, scope, found, items, stored) : found;
  const broken = [...ruleBreaks, ...(await variantMoves(tx, items))];
  if (broken.length > 0) throw new AppError("invalid_input", broken.map((violation) => violation.message).join(" "));
  // The database holds the order rules (9, 11, 16) as deferred unique keys: moves inside the call
  // pass, and the keys are checked here, where the error still has its words, not at the commit.
  try {
    await checkOrderKeysNow(tx);
  } catch (err) {
    const words = databaseWords(err, { undo });
    throw words !== null ? new AppError("invalid_input", words) : err;
  }
  return items;
}
