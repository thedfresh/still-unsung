import type { Prisma } from "@/generated/prisma/client";
import type { UpdateKind } from "@/generated/prisma/enums";
import { modelInfo } from "@/lib/content-access";
import { MADE_AFTER_IMPORT } from "@/lib/data/changes/added";
import { derivedOf } from "@/lib/data/changes/derived";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { setLabelOf } from "@/lib/data/labels";
import { PUBLIC_MAIN_PLACE_NAME, mainNameOf } from "@/lib/data/places/main-name";
import { NOTE_FLAG, isPublicNote, storedNoteIsPublic, visibleEntityWhere, visibleWhere, type VisibleKind } from "@/lib/data/visibility";
import { dateVenueLine, recordingsLine, setlistCorrectionLine, UNKNOWN_SONG, type DateParts, type SongChange } from "@/lib/data/wording";
import { asRow, eventsOf, num, rollBack, typeOf, type EventContext, type Ref, type SetlistState, type StoredItem, type UpdateEvent } from "./events";

/**
 * The rows of the updates page (HSA-652; data-model items 217, 218 and 220). Every applied save
 * stores the rows of its change here, in its own transaction (`recordUpdates`, called by the one
 * apply step). Previews and trial runs roll back, so they store nothing. An undo removes the rows
 * of the change it undoes; undoing that undo stores them again. An undo has no rows of its own.
 * Only public records reach a row, and each row keeps the records its line names.
 */

/** A row of `recent_updates`, ready to write. */
export interface UpdateRow {
  changesetId: number;
  kind: UpdateKind;
  changedAt: Date;
  firstShowId: number | null;
  showId: number | null;
  line: string | null;
  namedIds: number[];
}

const SHOWS = modelInfo("Show").table;
const rowsOfType = (items: readonly StoredItem[], type: string) => items.filter((item) => typeOf(item) === type);
const both = (item: StoredItem) => [asRow(item.before), asRow(item.after)];
const unique = (values: Iterable<number | null>): number[] => [...new Set([...values].filter((value): value is number => value !== null))];

/** The changesets that get rows: applied, not an undo, and made after the import. */
export const LISTED_CHANGESET: Prisma.ChangesetWhereInput = { status: "APPLIED", undoesId: null, ...MADE_AFTER_IMPORT };

/** The setlist state now of the shows a change touched: their sets and segments. */
export async function loadState(db: Tx, items: readonly StoredItem[]): Promise<SetlistState> {
  const setIds = new Set<number>();
  const segmentIds = new Set<number>();
  const showIds = new Set<number>();
  for (const item of items) {
    const type = typeOf(item);
    const rows = both(item);
    if (type === "Show") showIds.add(item.recordId);
    if (type === "Set") setIds.add(item.recordId);
    if (type === "Segment") segmentIds.add(item.recordId);
    for (const row of rows) {
      const show = num(row, "showId");
      if (show !== null && (type === "Set" || type === "LineupEntry")) showIds.add(show);
      for (const id of unique([num(row, "setId")])) setIds.add(id);
      for (const id of unique([num(row, "segmentId")])) segmentIds.add(id);
    }
  }
  if (setIds.size > 0 || segmentIds.size > 0) {
    const sets = await db.set.findMany({ where: { OR: [{ id: { in: [...setIds] } }, { segments: { some: { id: { in: [...segmentIds] } } } }] }, select: { showId: true } });
    for (const set of sets) showIds.add(set.showId);
  }
  if (showIds.size === 0) return { sets: new Map(), segments: new Map() };
  return readState(db, { showId: { in: [...showIds] } });
}

/** The setlist state of the sets that `where` picks, with their segments; no `where` reads every set. */
export async function readState(db: Tx, where: Prisma.SetWhereInput = {}): Promise<SetlistState> {
  const all = await db.set.findMany({ where, select: { id: true, showId: true, segments: { select: { id: true, workId: true, delivery: true } } } });
  const state: SetlistState = { sets: new Map(), segments: new Map() };
  for (const set of all) {
    state.sets.set(set.id, set.showId);
    for (const segment of set.segments) state.segments.set(segment.id, { setId: set.id, workId: segment.workId, delivery: segment.delivery });
  }
  return state;
}

/** What `eventsOf` reads from the database: the show of a record, the notes, the works of versions. */
export async function loadContext(db: Tx, items: readonly StoredItem[], before: SetlistState, after: SetlistState): Promise<EventContext> {
  const noteRows = rowsOfType(items, "Note");
  const updatedNotes = noteRows.filter((item) => item.before !== null && item.after !== null).map((item) => item.recordId);
  const attachments = updatedNotes.length > 0 ? await db.noteAttachment.findMany({ where: { noteId: { in: updatedNotes } }, select: { noteId: true, entityId: true } }) : [];
  const entityIds = unique([
    ...[...rowsOfType(items, "Citation"), ...rowsOfType(items, "NoteAttachment")].flatMap((item) => both(item).map((row) => num(row, "entityId"))),
    ...attachments.map((a) => a.entityId),
  ]);
  const noteIds = unique([...rowsOfType(items, "NoteAttachment").flatMap((item) => both(item).map((row) => num(row, "noteId"))), ...updatedNotes]);
  const versionIds = unique(rowsOfType(items, "Credit").flatMap((item) => both(item).map((row) => num(row, "versionId"))));
  const where = { id: { in: entityIds } };
  // One query at a time: the queries share the save's transaction.
  const anyEntity = entityIds.length > 0;
  const shows = anyEntity ? await db.show.findMany({ where, select: { id: true } }) : [];
  const sets = anyEntity ? await db.set.findMany({ where, select: { id: true, showId: true } }) : [];
  const segments = anyEntity ? await db.segment.findMany({ where, select: { id: true, set: { select: { showId: true } } } }) : [];
  const recordings = anyEntity ? await db.recording.findMany({ where, select: { id: true, showId: true } }) : [];
  const bills = anyEntity ? await db.billEntry.findMany({ where, select: { id: true, showId: true } }) : [];
  const lineups = anyEntity ? await db.lineupEntry.findMany({ where, select: { id: true, showId: true, set: { select: { showId: true } }, segment: { select: { set: { select: { showId: true } } } } } }) : [];
  const notes = noteIds.length > 0 ? await db.note.findMany({ where: { id: { in: noteIds } }, select: { id: true, ...NOTE_FLAG } }) : [];
  const versions = versionIds.length > 0 ? await db.version.findMany({ where: { id: { in: versionIds } }, select: { id: true, workId: true } }) : [];
  const showOf = new Map<number, number>();
  for (const show of shows) showOf.set(show.id, show.id);
  for (const set of sets) showOf.set(set.id, set.showId);
  for (const segment of segments) showOf.set(segment.id, segment.set.showId);
  for (const row of [...recordings, ...bills]) showOf.set(row.id, row.showId);
  for (const row of lineups) {
    const show = row.showId ?? row.set?.showId ?? row.segment?.set.showId ?? null;
    if (show !== null) showOf.set(row.id, show);
  }
  const noteMark = new Map(notes.map((note) => [note.id, isPublicNote(note)]));
  // A note the change deleted has only its stored row.
  for (const item of noteRows) if (!noteMark.has(item.recordId)) noteMark.set(item.recordId, storedNoteIsPublic(asRow(item.before)));
  const workOf = new Map(versions.map((version) => [version.id, version.workId]));
  return {
    before,
    after,
    showOfEntity: (id) => {
      const found = showOf.get(id);
      if (found !== undefined) return found;
      // A set or segment the change deleted: its show as it was before the change.
      const set = before.sets.get(id) ?? before.sets.get(before.segments.get(id)?.setId ?? -1);
      return set ?? null;
    },
    notePublic: (id) => noteMark.get(id) === true,
    attachmentsOf: (id) => attachments.filter((a) => a.noteId === id).map((a) => a.entityId),
    workOfVersion: (id) => workOf.get(id) ?? null,
  };
}

const KIND_TYPES: Record<VisibleKind, string> = Object.fromEntries(
  (["show", "segment", "work", "place", "recording", "person", "band", "source", "lineupEntry", "billEntry", "credit"] as const).map((kind) => [kind, kind.charAt(0).toUpperCase() + kind.slice(1)]),
) as Record<VisibleKind, string>;

/** For each record the events need: whether it exists now, and whether it is public. */
async function readVisibility(db: Tx, events: readonly UpdateEvent[]): Promise<(ref: Ref) => boolean> {
  const byKind = new Map<Ref["kind"], Set<number>>();
  for (const ref of events.flatMap((event) => event.refs)) {
    const set = byKind.get(ref.kind) ?? new Set<number>();
    set.add(ref.id);
    byKind.set(ref.kind, set);
  }
  const existing = new Set<string>();
  const visible = new Set<string>();
  for (const [kind, idSet] of byKind) {
    const ids = [...idSet];
    const read = kind === "entity" ? db.entity : delegateOf(db, KIND_TYPES[kind]);
    const shown = kind === "entity" ? visibleEntityWhere() : visibleWhere(kind);
    const reader = read as { findMany(args: object): Promise<Array<{ id: number }>> };
    const all = await reader.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const open = await reader.findMany({ where: { AND: [{ id: { in: ids } }, shown] }, select: { id: true } });
    for (const row of all) existing.add(`${kind}:${row.id}`);
    for (const row of open) visible.add(`${kind}:${row.id}`);
  }
  // A record that no longer exists is judged by its stored mark (`UpdateEvent.stored`); a later page check covers the rest.
  return (ref) => !existing.has(`${ref.kind}:${ref.id}`) || visible.has(`${ref.kind}:${ref.id}`);
}

/** The names a line needs: song titles, set labels, venues and recording types, from public records. */
async function readNames(db: Tx, events: readonly UpdateEvent[]) {
  const works = unique(events.flatMap((event) => (event.song ? [event.song.workId, event.song.oldWorkId] : [])));
  const sets = unique(events.map((event) => event.song?.setId ?? null));
  const places = unique(events.flatMap((event) => (event.dateVenue ? [num(event.dateVenue.before, "placeId"), num(event.dateVenue.after, "placeId")] : [])));
  const types = unique(events.map((event) => event.recordingTypeId ?? null));
  const workRows = works.length > 0 ? await db.work.findMany({ where: { id: { in: works } }, select: { id: true, title: true } }) : [];
  const setRows = sets.length > 0 ? await db.set.findMany({ where: { id: { in: sets } }, select: { id: true, setType: { select: { name: true, displayName: true } } } }) : [];
  const placeRows = places.length > 0 ? await db.place.findMany({ where: { id: { in: places } }, select: { id: true, ...PUBLIC_MAIN_PLACE_NAME } }) : [];
  const typeRows = types.length > 0 ? await db.recordingType.findMany({ where: { id: { in: types } }, select: { id: true, name: true } }) : [];
  return {
    work: new Map(workRows.map((row) => [row.id, row.title])),
    set: new Map(setRows.map((row) => [row.id, setLabelOf(row.setType)])),
    place: new Map(placeRows.map((row) => [row.id, mainNameOf(row)])),
    type: new Map(typeRows.map((row) => [row.id, row.name])),
  };
}

type Names = Awaited<ReturnType<typeof readNames>>;

/** One song change in words; null when a name it needs is not known any more. */
function songWords(event: UpdateEvent, names: Names): SongChange | null {
  const song = event.song!;
  const title = (id: number | null) => (id === null ? UNKNOWN_SONG : (names.work.get(id) ?? null));
  const now = title(song.workId);
  const set = song.setId === null ? "" : (names.set.get(song.setId) ?? "");
  if (now === null) return null;
  if (song.action === "replaced") {
    const old = title(song.oldWorkId);
    return old === null ? null : { action: "replaced", title: now, oldTitle: old, set };
  }
  return { action: song.action, title: now, set };
}

/** The line of one row, from its events. */
function lineOf(kind: UpdateKind, events: readonly UpdateEvent[], names: Names): string | null {
  if (kind === "SETLIST_CORRECTION") {
    const seen = new Set<string>();
    const songs = events.filter((event) => {
      const key = `${event.song!.segmentId}:${event.song!.action}`;
      return !seen.has(key) && seen.add(key);
    });
    return setlistCorrectionLine(songs.map((event) => songWords(event, names)));
  }
  if (kind === "DATE_VENUE_CORRECTION") {
    const first = events[0].dateVenue!;
    const last = events[events.length - 1].dateVenue!;
    const parts = (row: Record<string, unknown>) => {
      const place = num(row, "placeId");
      return { date: row as unknown as DateParts, place: place === null ? null : (names.place.get(place) ?? null), status: String(row.status) };
    };
    return dateVenueLine(parts(first.before), parts(last.after), events.some((event) => event.dateVenue!.placeChanged));
  }
  if (kind === "RECORDING_ADDED") return recordingsLine(events.map((event) => (event.recordingTypeId == null ? null : (names.type.get(event.recordingTypeId) ?? null))));
  return null;
}

/**
 * The rows of one change: its public events, one row for each kind and show (or, for a fact on no
 * show, each kind and record), with its line.
 */
export async function rowsOf(db: Tx, changeset: { id: number; appliedAt: Date }, events: readonly UpdateEvent[]): Promise<UpdateRow[]> {
  if (events.length === 0) return [];
  const isVisible = await readVisibility(db, events);
  const shown = events.filter((event) => event.stored && event.refs.every(isVisible));
  const groups = new Map<string, UpdateEvent[]>();
  for (const event of shown) {
    const key = `${event.kind}:${event.showId ?? `record ${event.target}`}`;
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  const names = await readNames(db, shown);
  return [...groups.values()].map((group) => ({
    changesetId: changeset.id,
    kind: group[0].kind,
    changedAt: changeset.appliedAt,
    firstShowId: group[0].showId,
    showId: group[0].showId,
    line: lineOf(group[0].kind, group, names),
    namedIds: unique(group.flatMap((event) => event.named)),
  }));
}

/** The columns of a stored item that the events read. */
export const ITEM_SELECT = { position: true, tableName: true, recordId: true, action: true, before: true, after: true, detail: true } as const;

/** Store the rows of one change from the records as they are now. Nothing for a change that gets no rows. */
async function storeRowsOf(tx: Tx, changesetId: number): Promise<void> {
  const changeset = await tx.changeset.findFirst({ where: { id: changesetId, ...LISTED_CHANGESET }, select: { id: true, appliedAt: true, items: { select: ITEM_SELECT, orderBy: { position: "asc" } } } });
  await tx.recentUpdate.deleteMany({ where: { changesetId } });
  if (!changeset?.appliedAt) return;
  const after = await loadState(tx, changeset.items);
  const before = rollBack(after, changeset.items);
  const events = eventsOf(changeset.items, await loadContext(tx, changeset.items, before, after));
  const rows = await rowsOf(tx, { id: changeset.id, appliedAt: changeset.appliedAt }, events);
  if (rows.length > 0) await tx.recentUpdate.createMany({ data: rows });
}

/**
 * The show to link for a show the archive may have lost: the show itself, the show a merge moved
 * it into, the show the same change moved its parts to, or null when it was deleted.
 */
async function liveShowOf(db: Tx, showId: number, depth = 0): Promise<number | null> {
  if (await db.show.findUnique({ where: { id: showId }, select: { id: true } })) return showId;
  if (depth > 10) return null;
  const deleted = await db.changesetItem.findFirst({
    where: { tableName: SHOWS, recordId: showId, action: "DELETE", changeset: { status: "APPLIED" } },
    orderBy: [{ changeset: { appliedAt: "desc" } }, { changesetId: "desc" }],
    select: { changesetId: true, detail: true },
  });
  if (!deleted) return null;
  const merged = derivedOf(deleted.detail)?.mergedInto;
  if (merged !== undefined) return liveShowOf(db, merged, depth + 1);
  const parts = ["Set", "Recording", "BillEntry", "LineupEntry"].map((type) => modelInfo(type).table);
  const moved = await db.changesetItem.findMany({ where: { changesetId: deleted.changesetId, action: "UPDATE", tableName: { in: parts } }, select: { before: true, after: true } });
  for (const item of moved) {
    const to = num(asRow(item.after), "showId");
    if (num(asRow(item.before), "showId") === showId && to !== null && to !== showId) return liveShowOf(db, to, depth + 1);
  }
  return null;
}

/**
 * Point the rows of the `touched` shows at a show that exists: after a merge, the show that is
 * left; after a delete, none. A row is checked again when its first show or its show now is
 * touched, so the undo of a merge, which moves the parts back, points the rows back too.
 */
export async function repointShows(db: Tx, touched: readonly number[]): Promise<void> {
  if (touched.length === 0) return;
  const rows = await db.recentUpdate.findMany({
    where: { firstShowId: { not: null }, OR: [{ firstShowId: { in: [...touched] } }, { showId: { in: [...touched] } }] },
    select: { firstShowId: true },
    distinct: ["firstShowId"],
  });
  for (const { firstShowId } of rows) {
    await db.recentUpdate.updateMany({ where: { firstShowId }, data: { showId: await liveShowOf(db, firstShowId as number) } });
  }
}

/**
 * After a change is applied, in its own transaction: store its rows. For an undo, remove the rows
 * of the change it undid, and when that change was itself an undo, store the rows of the change
 * that is applied again. Then point the rows at shows that exist.
 */
export async function recordUpdates(tx: Tx, changesetId: number, undoneId: number | null): Promise<void> {
  if (undoneId === null) {
    await storeRowsOf(tx, changesetId);
  } else {
    await tx.recentUpdate.deleteMany({ where: { changesetId: undoneId } });
    const undone = await tx.changeset.findUnique({ where: { id: undoneId }, select: { undoesId: true } });
    if (undone?.undoesId != null) await storeRowsOf(tx, undone.undoesId);
  }
  // The shows this change created or deleted, and every show whose parts it moved.
  const items = await tx.changesetItem.findMany({ where: { changesetId }, select: { tableName: true, recordId: true, action: true, before: true, after: true } });
  const created = items.filter((item) => item.tableName === SHOWS && item.action !== "UPDATE").map((item) => item.recordId);
  const moved = items.flatMap((item) => [num(asRow(item.before), "showId"), num(asRow(item.after), "showId")]);
  await repointShows(tx, unique([...created, ...moved]));
}
