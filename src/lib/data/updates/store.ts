import type { Prisma } from "@/generated/prisma/client";
import type { UpdateKind } from "@/generated/prisma/enums";
import { modelInfo } from "@/lib/content-access";
import { MADE_AFTER_IMPORT } from "@/lib/data/changes/added";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";
import { setLabelOf } from "@/lib/data/labels";
import { PUBLIC_MAIN_PLACE_NAME, mainNameOf } from "@/lib/data/places/main-name";
import { ENTITY_FLAG, NOTE_FLAG, isPublicNote, isShown, storedMarkOf, storedNoteIsPublic, visibleEntityWhere, visibleWhere, type VisibleKind } from "@/lib/data/visibility";
import { dateVenueLine, isTownKind, recordingsLine, setlistCorrectionLine, UNKNOWN_SONG, type DateParts, type SongChange } from "@/lib/data/wording";
import { asRow, eventsOf, num, rollBack, typeOf, type EventContext, type Ref, type SetlistState, type StoredItem, type UpdateEvent } from "./events";
import { ENTITY_TABLES, deleteItemsOf, repointShows, showsOfLostRecords, unique } from "./history";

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
  const all = await db.set.findMany({ where, select: { id: true, showId: true, segments: { select: { id: true, sortKey: true, workId: true, delivery: true } } } });
  const state: SetlistState = { sets: new Map(), segments: new Map() };
  for (const set of all) {
    state.sets.set(set.id, set.showId);
    for (const segment of set.segments) state.segments.set(segment.id, { setId: set.id, sortKey: segment.sortKey, workId: segment.workId, delivery: segment.delivery });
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
  // A record a later change merged away or deleted: its show as its delete item names it, so its rows follow that show.
  const lost = await showsOfLostRecords(db, entityIds.filter((id) => !showOf.has(id)));
  return {
    before,
    after,
    showOfEntity: (id) => {
      const found = showOf.get(id);
      if (found !== undefined) return found;
      // A set or segment the change deleted: its show as it was before the change.
      const set = before.sets.get(id) ?? before.sets.get(before.segments.get(id)?.setId ?? -1);
      return set ?? lost.get(id) ?? null;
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
  // A record that no longer exists is judged by the mark in its stored delete item. With no such item, the fact stays out.
  const tablesOf = (kind: Ref["kind"]): readonly string[] => (kind === "entity" ? ENTITY_TABLES : [modelInfo(KIND_TYPES[kind]).table]);
  const missing = [...byKind].flatMap(([kind, idSet]) => [...idSet].filter((id) => !existing.has(`${kind}:${id}`)).map((id) => ({ kind, id })));
  const deleted = await deleteItemsOf(db, unique(missing.map((ref) => ref.id)), [...new Set(missing.flatMap((ref) => tablesOf(ref.kind)))]);
  for (const ref of missing) {
    const item = deleted.find((row) => row.recordId === ref.id && tablesOf(ref.kind).includes(row.tableName));
    if (item && storedMarkOf(asRow(item.before))) visible.add(`${ref.kind}:${ref.id}`);
  }
  return (ref) => visible.has(`${ref.kind}:${ref.id}`);
}

/**
 * The public town above a place ("Berkeley" for the Keystone there), read through the save's own
 * transaction: the save never reads the shared place tree (rule 19). Null for none.
 */
async function townOf(db: Tx, placeId: number): Promise<string | null> {
  let at = (await db.place.findUnique({ where: { id: placeId }, select: { parentId: true } }))?.parentId ?? null;
  for (let depth = 0; at !== null && depth < 10; depth += 1) {
    const place = await db.place.findUnique({ where: { id: at }, select: { parentId: true, placeKind: { select: { name: true } }, ...ENTITY_FLAG, ...PUBLIC_MAIN_PLACE_NAME } });
    if (!place) return null;
    const name = isShown(place) ? mainNameOf(place) : null;
    if (name !== null && isTownKind(place.placeKind?.name ?? null)) return name;
    at = place.parentId;
  }
  return null;
}

/** The names a line needs: song titles, set labels, venues and their towns, recording types, from public records. */
async function readNames(db: Tx, events: readonly UpdateEvent[]) {
  const works = unique(events.flatMap((event) => (event.song ? [event.song.workId, event.song.oldWorkId] : [])));
  const sets = unique(events.map((event) => event.song?.setId ?? null));
  const setTypes = unique(events.flatMap((event) => (event.relabel ? [event.relabel.from, event.relabel.to] : [])));
  const places = unique(events.flatMap((event) => (event.dateVenue ? [num(event.dateVenue.before, "placeId"), num(event.dateVenue.after, "placeId")] : [])));
  const types = unique(events.map((event) => event.recordingTypeId ?? null));
  const workRows = works.length > 0 ? await db.work.findMany({ where: { id: { in: works } }, select: { id: true, title: true } }) : [];
  const setRows = sets.length > 0 ? await db.set.findMany({ where: { id: { in: sets } }, select: { id: true, setType: { select: { name: true, displayName: true } } } }) : [];
  const setTypeRows = setTypes.length > 0 ? await db.setType.findMany({ where: { id: { in: setTypes } }, select: { id: true, name: true, displayName: true } }) : [];
  const placeRows = places.length > 0 ? await db.place.findMany({ where: { id: { in: places } }, select: { id: true, ...PUBLIC_MAIN_PLACE_NAME } }) : [];
  const typeRows = types.length > 0 ? await db.recordingType.findMany({ where: { id: { in: types } }, select: { id: true, name: true } }) : [];
  const place = new Map(placeRows.map((row) => [row.id, mainNameOf(row)]));
  // Two venues of one name are told apart by their towns ("Keystone, Berkeley"): read a town only then.
  const town = new Map<number, string | null>();
  for (const event of events) {
    const from = num(event.dateVenue?.before ?? null, "placeId");
    const to = num(event.dateVenue?.after ?? null, "placeId");
    if (from === null || to === null || from === to || place.get(from) == null || place.get(from) !== place.get(to)) continue;
    for (const id of [from, to]) if (!town.has(id)) town.set(id, await townOf(db, id));
  }
  return {
    work: new Map(workRows.map((row) => [row.id, row.title])),
    set: new Map(setRows.map((row) => [row.id, setLabelOf(row.setType)])),
    setType: new Map(setTypeRows.map((row) => [row.id, setLabelOf(row)])),
    place,
    town,
    type: new Map(typeRows.map((row) => [row.id, row.name])),
  };
}

type Names = Awaited<ReturnType<typeof readNames>>;

/** One song change in words; null when a name it needs is not known any more. */
function songWords(event: UpdateEvent, names: Names): SongChange | null {
  if (event.relabel) {
    const label = (id: number | null) => (id === null ? "" : (names.setType.get(id) ?? null));
    return { action: "relabeled", oldSet: label(event.relabel.from), set: label(event.relabel.to) };
  }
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
      const key = event.relabel ? `set ${event.relabel.setId}` : `${event.song!.segmentId}:${event.song!.action}`;
      return !seen.has(key) && seen.add(key);
    });
    return setlistCorrectionLine(songs.map((event) => songWords(event, names)));
  }
  if (kind === "DATE_VENUE_CORRECTION") {
    const first = events[0].dateVenue!;
    const last = events[events.length - 1].dateVenue!;
    const parts = (row: Record<string, unknown>) => {
      const place = num(row, "placeId");
      const name = place === null ? null : (names.place.get(place) ?? null);
      return { date: row as unknown as DateParts, place: name, placeUnknown: place !== null && name === null, town: place === null ? null : (names.town.get(place) ?? null), status: String(row.status) };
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
