import { AppError } from "@/lib/errors";
import { withType, type Row } from "@/lib/changes/labels";
import { countList } from "@/lib/changes/readout";
import { isList, MODEL, modelInfo, usesEntityPublicFlag } from "@/lib/content-access";
import { shownNamesProblem, type FieldValue, type ParsedEdit } from "@/lib/validation/content";
import { baseSlugOf, followSlug } from "@/lib/data/addresses/follow";
import { keepOldPath } from "@/lib/data/addresses/keep-old";
import { followsSlugRule } from "@/lib/data/addresses/slugs";
import { rewriteBacklinks } from "@/lib/data/backlinks";
import { NamedPlaces } from "@/lib/data/changes/place-slugs";
import { placeSegment } from "@/lib/data/changes/placement";
import { readDerived, type DerivedLinks } from "@/lib/data/changes/derived";
import { findOrderTies } from "@/lib/data/shows/show-times";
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

/** True when the error is the database's refusal of a segment with a parent (`segments_not_nested_check`). */
function refusesNesting(err: unknown): boolean {
  const text = err instanceof Error ? `${err.message} ${JSON.stringify((err as { meta?: unknown }).meta ?? "")}` : "";
  return text.includes("segments_not_nested_check");
}

/** Turn a database error into a fixed, safe message that names the edit. */
export function mapDbError(err: unknown, index: number, edit: ParsedEdit): unknown {
  const code = typeof err === "object" && err !== null && "code" in err ? (err as { code: unknown }).code : null;
  if (edit.type === "Segment" && refusesNesting(err)) return new AppError("invalid_input", `Edit ${index}: a segment cannot be nested.`);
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

/** Item 123: a credit that names a passage must also name the work that owns the passage. */
async function checkCreditPassage(tx: Tx, index: number, row: Row): Promise<void> {
  if (row.passageId == null) return;
  const passage = await tx.passage.findUnique({ where: { id: row.passageId as number }, select: { workId: true } });
  if (!passage) return;
  if (row.workId == null) {
    throw new AppError("invalid_input", `Edit ${index}: a credit for a passage must also name the work that the passage belongs to.`);
  }
  if (passage.workId !== row.workId) {
    throw new AppError("invalid_input", `Edit ${index}: passage ${row.passageId as number} belongs to another work, not work ${row.workId as number}. Choose a passage of the credited work.`);
  }
}

/** Item 123: a passage with credits stays with its work, or those credits would name the wrong work. */
async function checkPassageMove(tx: Tx, index: number, passageId: number): Promise<void> {
  const credits = await tx.credit.count({ where: { passageId } });
  if (credits > 0) {
    throw new AppError("invalid_input", `Edit ${index}: passage ${passageId} has ${credits} credit${credits === 1 ? "" : "s"}, so it cannot move to another work. Change or remove the credits first.`);
  }
}

/** Item 52: a note or guide page keeps its backlinks in step with its text, in the same transaction. */
async function syncBacklinks(tx: Tx, type: string, row: Row): Promise<void> {
  if (type === "Note") await rewriteBacklinks(tx, { fromNoteId: row.id as number }, String(row.body ?? ""));
  if (type === "GuidePage") await rewriteBacklinks(tx, { fromGuidePageId: row.id as number }, String(row.body ?? ""));
}

/** Work names: the resulting row must keep the shown names inside the other names. */
function checkWorkNames(index: number, row: Row): void {
  const problem = shownNamesProblem(row);
  if (problem) throw new AppError("invalid_input", `Edit ${index}: ${problem}`);
}

async function createRecord(tx: Tx, index: number, edit: ParsedEdit, values: Record<string, unknown>): Promise<AppliedItem> {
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
  if (edit.type === "Credit") await checkCreditPassage(tx, index, after);
  if (edit.type === "Work") checkWorkNames(index, after);
  await syncBacklinks(tx, edit.type, after);
  return { index, op: "create", type: edit.type, id, expectedRev: null, before: null, after };
}

async function updateRecord(tx: Tx, index: number, edit: ParsedEdit, values: Record<string, unknown>): Promise<AppliedItem> {
  const id = edit.id as number;
  const before = await readRow(tx, edit.type, id);
  if (edit.type === "Source" && "title" in values && before?.zoteroKey != null) {
    throw new AppError("invalid_input", `Edit ${index}: this source is linked to Zotero, so its title is read-only. Change the title in Zotero.`);
  }
  const entityFlag = usesEntityPublicFlag(edit.type);
  const { isPublic, pageText, ...others } = values;
  const columns = entityFlag ? others : values;
  const slugKind = followsSlugRule(edit.type) && !("slug" in values) ? edit.type : null;
  const baseBefore = slugKind ? await baseSlugOf(tx, slugKind, id) : undefined;
  const result = await delegateOf(tx, edit.type).updateMany({
    where: { id, rev: edit.rev },
    data: { ...columns, rev: { increment: 1 } },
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
  if (edit.type === "Credit") await checkCreditPassage(tx, index, after);
  if (edit.type === "Work") checkWorkNames(index, after);
  if (edit.type === "Passage" && after.workId !== before.workId) await checkPassageMove(tx, index, id);
  await syncBacklinks(tx, edit.type, after);
  await keepOldPath(tx, edit.type, id, before.slug, after.slug);
  return { index, op: "update", type: edit.type, id, expectedRev: edit.rev ?? null, before, after };
}

/** The fields that point at a record of this type, by model: what can stay attached to it. */
export function referrersOf(type: string): Map<string, string[]> {
  const kind = modelInfo(type).entityKind;
  const out = new Map<string, string[]>();
  for (const [model, info] of Object.entries(MODEL.models)) {
    // Backlinks and addresses are derived: the database removes them with the record.
    if (model === "Backlink" || model === "Address") continue;
    for (const [field, value] of Object.entries(info.fields)) {
      if (field === "id" || !value.fk) continue;
      if (value.fk === type || (kind !== null && value.fk === "Entity")) out.set(model, [...(out.get(model) ?? []), field]);
    }
  }
  return out;
}

/**
 * What still points at a record: a count and the first few IDs for each type. Empty when nothing
 * does. `evidence` counts the changes that name the record as their evidence. The agent cannot
 * move those, so they are kept apart from the attachments.
 */
async function findAttached(tx: Tx, type: string, id: number): Promise<{ counts: Map<string, number>; examples: string[]; evidence: number }> {
  const counts = new Map<string, number>();
  const examples: string[] = [];
  let evidence = 0;
  for (const [model, fields] of referrersOf(type)) {
    const where = { OR: fields.map((field) => ({ [field]: id })) };
    const delegate = delegateOf(tx, model);
    const count = await delegate.count({ where });
    if (count === 0) continue;
    if (model === "Changeset") {
      evidence += count;
      continue;
    }
    counts.set(model, count);
    const rows = await delegate.findMany({ where, select: { id: true }, take: 3 });
    examples.push(...rows.map((row) => `${model} ${String(row.id)}`));
  }
  return { counts, examples, evidence };
}

/** The message for a record that is the evidence of earlier changes. */
export function evidenceRefusal(index: number, name: string, count: number): string {
  return `Edit ${index}: ${name} is the evidence for ${count} ${count === 1 ? "change" : "changes"} and cannot be deleted.`;
}

async function deleteRecord(tx: Tx, index: number, edit: ParsedEdit): Promise<AppliedItem> {
  const id = edit.id as number;
  const before = await readRow(tx, edit.type, id);
  if (!before) throw new AppError("not_found", `Edit ${index}: ${edit.type} ${id} does not exist.`);
  if (edit.rev !== undefined && before.rev !== edit.rev) {
    throw new ConflictAbort([{ index, type: edit.type, id, expectedRev: edit.rev, current: before, proposed: {} }]);
  }
  const attached = await findAttached(tx, edit.type, id);
  const name = attached.counts.size > 0 || attached.evidence > 0 ? withType(edit.type, await labelRow(tx, edit.type, before, true)) : "";
  if (attached.evidence > 0) throw new AppError("invalid_input", evidenceRefusal(index, name, attached.evidence));
  if (attached.counts.size > 0) {
    throw new AppError(
      "invalid_input",
      `Edit ${index}: ${name} cannot be deleted. It still has ${countList(attached.counts)} attached (${attached.examples.join(", ")}). Delete them or move them to another record first, in the same call.`,
    );
  }
  // Keep the current path, so the delete turns it into a 410. Read it as derived: an undo points it back.
  await keepOldPath(tx, edit.type, id, before.slug, null);
  const derived = modelInfo(edit.type).entityKind ? await readDerived(tx, id) : null;
  const result = await delegateOf(tx, edit.type).deleteMany({ where: { id, ...(edit.rev === undefined ? {} : { rev: edit.rev }) } });
  if (result.count !== 1) throw new ConflictAbort([{ index, type: edit.type, id, expectedRev: edit.rev ?? 0, current: await readRow(tx, edit.type, id), proposed: {} }]);
  if (modelInfo(edit.type).entityKind) await tx.entity.deleteMany({ where: { id } });
  return { index, op: "delete", type: edit.type, id, expectedRev: edit.rev ?? null, before, after: null, ...(derived ? { derived } : {}) };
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
 * commits it for an apply.
 */
export async function writeEdits(tx: Tx, edits: ParsedEdit[]): Promise<AppliedItem[]> {
  const refIds = new Map<string, number>();
  const items: AppliedItem[] = [];
  const named = new NamedPlaces();
  const all: Indexed = [...edits.entries()];
  const order = [...all.filter(([, e]) => e.op !== "delete"), ...(await orderDeletes(tx, all.filter(([, e]) => e.op === "delete")))];
  for (const [index, edit] of order) {
    try {
      if (edit.op === "delete") {
        await named.note(tx, index, edit, {});
        items.push(await deleteRecord(tx, index, edit));
        continue;
      }
      const resolved = resolveRefs(edit.type, edit.fields, refIds);
      const values = edit.placement ? await placeSegment(tx, index, edit.placement, resolved, refIds) : resolved;
      await named.note(tx, index, edit, values);
      const item = edit.op === "create" ? await createRecord(tx, index, edit, values) : await updateRecord(tx, index, edit, values);
      if (edit.ref !== undefined) refIds.set(edit.ref, item.id);
      items.push(item);
    } catch (err) {
      throw mapDbError(err, index, edit);
    }
  }
  // Rule 8 for places: a place's slug follows its latest name.
  await named.follow(tx, items);
  // Rule 5: shows that tie on date and time need distinct orders. Checked once, after every edit,
  // so one call can set the time or the order of each show of the date.
  const shows = items.filter((item) => item.type === "Show" && item.op !== "delete").map((item) => item.id);
  const ties = await findOrderTies(tx, shows);
  if (ties.length > 0) throw new AppError("invalid_input", ties.join(" "));
  return items;
}
