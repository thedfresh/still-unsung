import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import type { Tx } from "@/lib/data/changes/rows";
import { adminShowName } from "@/lib/data/labels";
import { MAIN_PLACE_NAME, mainNameOf } from "@/lib/data/places/main-name";
import { ADMIN_SHOW_NAME_SELECT, JOIN } from "@/lib/data/shows/review-queries";
import { AppError } from "@/lib/errors";
import type { Actor } from "@/lib/roles";
import { MAX_DRAFT_LENGTH, type DraftKind, type DraftRef } from "@/lib/validation/drafts";

/**
 * Server drafts. An editor's unsaved work is kept here, one draft per
 * person per record, so it follows the curator from one device to another. A draft is not
 * content: it makes no changeset, and no reader or agent sees it. A save or a discard clears it.
 *
 * The body is the editor's own state: the records as the editor read them, each with its `rev`,
 * and the work not yet saved. The editor turns it into edits for the shared save; the server
 * keeps it as it comes. Only the admin edits through the editors, so only the admin has drafts.
 */

function assertEditor(actor: Actor): void {
  if (actor.role !== "ADMIN") throw new AppError("forbidden");
}

const whereOf = (actor: Actor, ref: DraftRef) => ({ userId_kind_recordKey: { userId: actor.id, kind: ref.kind, recordKey: ref.key } });

/** The actor's draft of this record, or null when there is none. */
export async function loadDraft(actor: Actor, ref: DraftRef): Promise<unknown> {
  assertEditor(actor);
  const row = await getPrisma().draft.findUnique({ where: whereOf(actor, ref), select: { body: true } });
  return row?.body ?? null;
}

/** Keep the actor's draft of this record, in place of the one kept before. True when this made the draft (there was none before). */
export async function saveDraft(actor: Actor, ref: DraftRef, body: unknown, db: Pick<Tx, "draft"> = getPrisma()): Promise<boolean> {
  assertEditor(actor);
  const text = JSON.stringify(body ?? null);
  if (body === null || body === undefined || text.length > MAX_DRAFT_LENGTH) {
    throw new AppError("invalid_input", "The draft is empty or too large to keep.");
  }
  const value = JSON.parse(text) as Prisma.InputJsonValue;
  const where = whereOf(actor, ref);
  const before = await db.draft.findUnique({ where, select: { id: true } });
  await db.draft.upsert({
    where,
    create: { userId: actor.id, kind: ref.kind, recordKey: ref.key, body: value },
    update: { body: value },
  });
  return before === null;
}

/** Clear the actor's draft of this record. Nothing happens when there is none. True when a draft was removed. */
export async function discardDraft(actor: Actor, ref: DraftRef): Promise<boolean> {
  assertEditor(actor);
  const { count } = await getPrisma().draft.deleteMany({ where: { userId: actor.id, kind: ref.kind, recordKey: ref.key } });
  return count > 0;
}

/** One kept draft, for the Drafts tab: which editor, which record, its name, and when it was last kept. */
export interface DraftLine {
  kind: DraftKind;
  key: string;
  /** The record's name in context; null for a new record, or one that no longer exists. */
  name: string | null;
  updatedAt: Date;
}

const idsOf = (rows: { kind: string; recordKey: string }[], kinds: DraftKind[]): number[] => [
  ...new Set(rows.filter((row) => kinds.includes(row.kind as DraftKind) && /^\d+$/.test(row.recordKey)).map((row) => Number(row.recordKey))),
];

/** The names of the records the drafts are about: one `findMany` per kind present, never one per row. */
async function draftNames(rows: { kind: string; recordKey: string }[]): Promise<Map<string, string>> {
  const db = getPrisma();
  const names = new Map<string, string>();
  const put = (kind: DraftKind, id: number, name: string) => names.set(`${kind}:${id}`, name);
  const showIds = idsOf(rows, ["show"]);
  const workIds = idsOf(rows, ["work", "lyrics"]);
  const personIds = idsOf(rows, ["person"]);
  const bandIds = idsOf(rows, ["band"]);
  const placeIds = idsOf(rows, ["place"]);
  const sourceIds = idsOf(rows, ["source"]);
  const guideIds = idsOf(rows, ["guide"]);
  const [shows, works, people, bands, places, sources, guides] = await Promise.all([
    showIds.length
      ? db.show.findMany({ ...JOIN, where: { id: { in: showIds } }, select: { id: true, band: { select: { name: true } }, ...ADMIN_SHOW_NAME_SELECT } })
      : [],
    workIds.length ? db.work.findMany({ where: { id: { in: workIds } }, select: { id: true, title: true } }) : [],
    personIds.length ? db.person.findMany({ where: { id: { in: personIds } }, select: { id: true, name: true } }) : [],
    bandIds.length ? db.band.findMany({ where: { id: { in: bandIds } }, select: { id: true, name: true } }) : [],
    placeIds.length ? db.place.findMany({ ...JOIN, where: { id: { in: placeIds } }, select: { id: true, ...MAIN_PLACE_NAME } }) : [],
    sourceIds.length ? db.source.findMany({ where: { id: { in: sourceIds } }, select: { id: true, title: true } }) : [],
    guideIds.length ? db.guidePage.findMany({ where: { id: { in: guideIds } }, select: { id: true, title: true } }) : [],
  ]);
  for (const show of shows) put("show", show.id, [adminShowName(show), show.band?.name].filter(Boolean).join(" · "));
  for (const work of works) {
    put("work", work.id, work.title);
    put("lyrics", work.id, work.title);
  }
  for (const person of people) put("person", person.id, person.name);
  for (const band of bands) put("band", band.id, band.name);
  for (const place of places) {
    const name = mainNameOf(place);
    if (name !== null) put("place", place.id, name);
  }
  for (const source of sources) put("source", source.id, source.title);
  for (const guide of guides) put("guide", guide.id, guide.title);
  return names;
}

/** The actor's kept drafts, the newest first, each with its record's name. The body is not read. */
export async function listDrafts(actor: Actor): Promise<DraftLine[]> {
  assertEditor(actor);
  const rows = await getPrisma().draft.findMany({
    where: { userId: actor.id },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    select: { kind: true, recordKey: true, updatedAt: true },
  });
  const names = await draftNames(rows);
  return rows.map((row) => ({
    kind: row.kind as DraftKind,
    key: row.recordKey,
    name: names.get(`${row.kind}:${row.recordKey}`) ?? null,
    updatedAt: row.updatedAt,
  }));
}

/**
 * Which of these records of one kind hold a kept draft of the actor's: their keys. A song's
 * performance list marks the rows whose show holds one (HSA-535). One query. The body is not read.
 */
export async function keptDraftKeys(actor: Actor, kind: DraftKind, keys: readonly string[]): Promise<Set<string>> {
  assertEditor(actor);
  if (keys.length === 0) return new Set();
  const rows = await getPrisma().draft.findMany({ where: { userId: actor.id, kind, recordKey: { in: [...keys] } }, select: { recordKey: true } });
  return new Set(rows.map((row) => row.recordKey));
}

/** How many drafts the actor keeps. One query. */
export async function countKeptDrafts(actor: Actor): Promise<number> {
  assertEditor(actor);
  return getPrisma().draft.count({ where: { userId: actor.id } });
}
