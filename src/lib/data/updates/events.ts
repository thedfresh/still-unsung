import type { UpdateKind } from "@/generated/prisma/enums";
import type { Row } from "@/lib/changes/labels";
import { isTalkSegment } from "@/lib/counting/talk";
import { SYSTEM_FIELDS, typeOfTable } from "@/lib/content-access";
import { isNeverPublicField } from "@/lib/visibility/private-fields";
import { same } from "@/lib/same-value";
import { storedMarkOf, type VisibleKind } from "@/lib/data/visibility";
import { canceledWords, dateMoved, type DateParts } from "@/lib/data/wording";

/**
 * The public facts of one stored change (data-model items 217, 218 and 220): which kind each fact
 * is, and on which show. Pure: the caller reads the database and passes the setlist state before
 * and after the change. A save and the past-changes script both call `eventsOf`, so a change gets
 * the same facts either way.
 */

/** One stored item of a change, as the `changeset_items` table keeps it. */
export interface StoredItem {
  position: number;
  tableName: string;
  recordId: number;
  action: string;
  before: unknown;
  after: unknown;
  detail: unknown;
}

/** A segment as the setlist state keeps it. */
export interface SegmentState {
  setId: number;
  sortKey: string;
  workId: number | null;
  delivery: string | null;
}

/** Which show each set is in, and which set each segment is in: enough to count a show's segments. */
export interface SetlistState {
  sets: Map<number, number>;
  segments: Map<number, SegmentState>;
}

/** A record the fact needs to be public now. `entity` is any record, by its shared ID. */
export interface Ref {
  kind: VisibleKind | "entity";
  id: number;
}

/** What happened to one song, by IDs; the store looks up the names. */
export interface SongEvent {
  segmentId: number;
  action: "added" | "removed" | "replaced" | "moved" | "reordered" | "segue" | "corrected";
  workId: number | null;
  oldWorkId: number | null;
  setId: number | null;
}

/** One public fact, before the visibility check and the grouping into rows. */
export interface UpdateEvent {
  kind: UpdateKind;
  /** The show the fact is on; null for a fact on no show (a song credit). */
  showId: number | null;
  /** A fact on no show is grouped by this record: the work of a credit, the record a citation is on. */
  target: number | null;
  /** The records that must be public now, when they still exist. */
  refs: Ref[];
  /** False when a stored row of the fact was private when the change was made (a deleted record has only that). */
  stored: boolean;
  /**
   * The records the line names and the record the fact is on, by shared ID: the page shows the fact
   * only while each one is public. A song names its segment, a relabeled set its set, a lineup or
   * bill entry and a credit name themselves, and a note's fact names the record the note is on.
   * A note has no shared ID, so a note made private later still counts. Only a number shows.
   */
  named: number[];
  song?: SongEvent;
  dateVenue?: { before: Row; after: Row; placeChanged: boolean };
  recordingTypeId?: number | null;
  /** A set with a new label: its set types before and after. */
  relabel?: { setId: number; from: number | null; to: number | null };
}

/** What `eventsOf` needs from the database, besides the setlist state. */
export interface EventContext {
  before: SetlistState;
  after: SetlistState;
  /** The show a record is on (the show itself, a set, a segment, a recording, a bill or lineup entry); null for none. */
  showOfEntity: (entityId: number) => number | null;
  /** Whether a note is public: after the change, else as it was before a delete. */
  notePublic: (noteId: number) => boolean;
  /** The records a note is attached to, after the change. */
  attachmentsOf: (noteId: number) => number[];
  /** The work of a version. */
  workOfVersion: (versionId: number) => number | null;
}

/** A stored JSON value as a row; null for none. */
export const asRow = (value: unknown): Row | null => (value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Row) : null);
/** A number column of a row; null when it is empty or not a number. */
export const num = (row: Row | null, key: string): number | null => (row && typeof row[key] === "number" ? (row[key] as number) : null);
const ids = (...values: Array<number | null>): number[] => [...new Set(values.filter((value): value is number => value !== null))];
const markOf = storedMarkOf;

/** The type of a stored item's table: "Segment" for `segments`. */
export const typeOf = (item: StoredItem): string => typeOfTable(item.tableName) ?? item.tableName;

const segmentOf = (row: Row): SegmentState => ({ setId: row.setId as number, sortKey: String(row.sortKey), workId: num(row, "workId"), delivery: (row.delivery as string | null) ?? null });

/** A copy of the state, as it was before the change: each item's `before` written back, last item first. */
export function rollBack(state: SetlistState, items: readonly StoredItem[]): SetlistState {
  const out: SetlistState = { sets: new Map(state.sets), segments: new Map(state.segments) };
  rollBackInPlace(out, items);
  return out;
}

/** The same, changing the state itself: the past-changes script walks back through every change. */
export function rollBackInPlace(state: SetlistState, items: readonly StoredItem[]): void {
  for (const item of [...items].sort((a, b) => b.position - a.position)) {
    const before = asRow(item.before);
    const type = typeOf(item);
    if (type === "Set") {
      if (before === null) state.sets.delete(item.recordId);
      else state.sets.set(item.recordId, before.showId as number);
    } else if (type === "Segment") {
      if (before === null) state.segments.delete(item.recordId);
      else state.segments.set(item.recordId, segmentOf(before));
    }
  }
}

/** How many segments each show has in a state. */
function segmentCounts(state: SetlistState): Map<number, number> {
  const counts = new Map<number, number>();
  for (const segment of state.segments.values()) {
    const show = state.sets.get(segment.setId);
    if (show !== undefined) counts.set(show, (counts.get(show) ?? 0) + 1);
  }
  return counts;
}

/** The show of a lineup entry, a bill entry or a recording: its own show, else its set's or its segment's. */
function showOfPart(state: SetlistState, row: Row | null): number | null {
  const show = num(row, "showId");
  if (show !== null) return show;
  const set = num(row, "setId");
  if (set !== null) return state.sets.get(set) ?? null;
  const segment = num(row, "segmentId");
  const setOfSegment = segment === null ? undefined : state.segments.get(segment)?.setId;
  return setOfSegment === undefined ? null : (state.sets.get(setOfSegment) ?? null);
}

/** The fields of a segment whose change corrects the song in the setlist, with what happened. */
const CORRECTED_FIELDS = ["extent", "playedCertainty", "workCertainty", "delivery"];
/** The fields of a show that make its start time. */
const TIME_FIELDS = ["timeLabel", "scheduledTime", "scheduledTimeCertainty"];

/**
 * True when an update changed no field that a public reader can show: only private fields (a
 * citation's excerpt or note, words as heard), or nothing but its `rev`. Such a change stores no row.
 */
function changesNoPublicField(item: StoredItem): boolean {
  const before = asRow(item.before);
  const after = asRow(item.after);
  if (!before || !after) return false;
  const type = typeOf(item);
  const fields = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...fields].every((field) => SYSTEM_FIELDS.has(field) || same(before[field], after[field]) || isNeverPublicField(type, field));
}

/** The song changes of one segment item, each with its show. */
function songChanges(item: StoredItem, ctx: EventContext): Array<{ show: number; song: SongEvent; row: Row }> {
  const before = asRow(item.before);
  const after = asRow(item.after);
  const talk = (row: Row | null) => row === null || isTalkSegment({ delivery: row.delivery as string | null, workId: num(row, "workId") });
  // Talk is not a song: stage talk stores no row (item 217).
  if (talk(before) && talk(after)) return [];
  const beforeShow = before ? (ctx.before.sets.get(before.setId as number) ?? null) : null;
  const afterShow = after ? (ctx.after.sets.get(after.setId as number) ?? null) : null;
  const song = (row: Row, action: SongEvent["action"], oldWorkId: number | null = null): SongEvent => ({ segmentId: item.recordId, action, workId: num(row, "workId"), oldWorkId, setId: num(row, "setId") });
  const out: Array<{ show: number; song: SongEvent; row: Row }> = [];
  // Talk that becomes a song is an added song; a song that becomes talk is a removed one.
  const wasSong = before !== null && beforeShow !== null && !talk(before);
  const isSong = after !== null && afterShow !== null && !talk(after);
  if (after && afterShow !== null && isSong && (!wasSong || beforeShow !== afterShow)) out.push({ show: afterShow, song: song(after, "added"), row: after });
  if (before && beforeShow !== null && wasSong && (!isSong || beforeShow !== afterShow)) out.push({ show: beforeShow, song: song(before, "removed"), row: before });
  if (!before || !after || !wasSong || !isSong || beforeShow !== afterShow || afterShow === null) return out;
  let action: SongEvent["action"] | null = null;
  if (num(before, "workId") !== num(after, "workId")) action = "replaced";
  else if (before.setId !== after.setId) action = "moved";
  else if (before.sortKey !== after.sortKey) action = "reordered";
  else if (before.joinsNext !== after.joinsNext) action = "segue";
  else if (CORRECTED_FIELDS.some((field) => before[field] !== after[field])) action = "corrected";
  if (action) out.push({ show: afterShow, song: song(after, action, action === "replaced" ? num(before, "workId") : null), row: after });
  return out;
}

/** The song changes of a set that moved to another show: each of its songs leaves one show and joins the other. */
function setMoves(item: StoredItem, ctx: EventContext): Array<{ show: number; song: SongEvent; row: Row }> {
  const before = asRow(item.before);
  const after = asRow(item.after);
  const from = num(before, "showId");
  const to = num(after, "showId");
  if (!before || !after || from === to || from === null || to === null) return [];
  const out: Array<{ show: number; song: SongEvent; row: Row }> = [];
  for (const [segmentId, segment] of ctx.after.segments) {
    if (segment.setId !== item.recordId || isTalkSegment(segment)) continue;
    const song = (action: SongEvent["action"]): SongEvent => ({ segmentId, action, workId: segment.workId, oldWorkId: null, setId: item.recordId });
    out.push({ show: to, song: song("added"), row: after }, { show: from, song: song("removed"), row: before });
  }
  return out;
}

/** The song right after a segment in its set, past any talk; null at the end of the set. */
function nextSong(state: SetlistState, segmentId: number): number | null {
  const at = state.segments.get(segmentId);
  if (!at) return null;
  let next: [number, SegmentState] | null = null;
  for (const [id, segment] of state.segments) {
    if (segment.setId !== at.setId || segment.sortKey <= at.sortKey || isTalkSegment(segment)) continue;
    if (next === null || segment.sortKey < next[1].sortKey) next = [id, segment];
  }
  return next?.[0] ?? null;
}

/**
 * The segue changes that only follow a song added or removed right after them: a save that adds a
 * song beside a segue moves the segue. They are not a second change. A segue changed elsewhere in
 * the set is one.
 */
function withoutFollowingSegues(events: UpdateEvent[], ctx: EventContext): UpdateEvent[] {
  const songsOf = (action: SongEvent["action"]) => new Set(events.flatMap((event) => (event.song?.action === action ? [event.song.segmentId] : [])));
  const added = songsOf("added");
  const removed = songsOf("removed");
  if (added.size === 0 && removed.size === 0) return events;
  return events.filter(({ song }) => {
    if (song?.action !== "segue") return true;
    const [was, is] = [nextSong(ctx.before, song.segmentId), nextSong(ctx.after, song.segmentId)];
    return !(was !== null && removed.has(was)) && !(is !== null && added.has(is));
  });
}

/**
 * The public facts of one change. `items` are the change's stored items. A fact on a show that the
 * same change deleted is left out: its show is gone, and the show that takes its parts has facts
 * of its own. An update that changed only private fields has no fact.
 */
export function eventsOf(items: readonly StoredItem[], ctx: EventContext): UpdateEvent[] {
  const events: UpdateEvent[] = [];
  const beforeCounts = segmentCounts(ctx.before);
  const deletedShows = new Set(items.filter((item) => typeOf(item) === "Show" && item.after === null).map((item) => item.recordId));
  const showFact = (kind: UpdateKind, show: number | null, row: Row | null, more: Pick<Partial<UpdateEvent>, "refs" | "named" | "song" | "dateVenue" | "recordingTypeId" | "relabel"> = {}) => {
    if (show === null || deletedShows.has(show)) return;
    const { refs = [], named = [], ...rest } = more;
    events.push({ kind, showId: show, target: null, refs: [{ kind: "show", id: show }, ...refs], stored: markOf(row), named, ...rest });
  };
  const songFact = (show: number, song: SongEvent, row: Row) => {
    const kind: UpdateKind = (beforeCounts.get(show) ?? 0) === 0 ? "NEW_SETLIST" : "SETLIST_CORRECTION";
    const works = ids(song.workId, song.oldWorkId);
    const refs: Ref[] = [{ kind: "segment", id: song.segmentId }, ...works.map((id): Ref => ({ kind: "work", id }))];
    showFact(kind, show, row, { refs, named: [...works, song.segmentId], song });
  };

  for (const item of items) {
    if (changesNoPublicField(item)) continue;
    const before = asRow(item.before);
    const after = asRow(item.after);
    const row = after ?? before;
    switch (typeOf(item)) {
      case "Show": {
        if (before === null) showFact("NEW_DATE", item.recordId, after);
        if (!before || !after) break;
        const placeChanged = num(before, "placeId") !== num(after, "placeId");
        const moved = dateMoved(before as unknown as DateParts, after as unknown as DateParts);
        if (moved || placeChanged || canceledWords(String(before.status), String(after.status)) !== null) {
          const places = placeChanged ? ids(num(before, "placeId"), num(after, "placeId")) : [];
          showFact("DATE_VENUE_CORRECTION", item.recordId, after, { refs: places.map((id): Ref => ({ kind: "place", id })), named: places, dateVenue: { before, after, placeChanged } });
        }
        if (TIME_FIELDS.some((field) => !same(before[field], after[field]))) showFact("START_TIME", item.recordId, after);
        break;
      }
      case "Segment":
        for (const change of songChanges(item, ctx)) songFact(change.show, change.song, change.row);
        break;
      case "Set": {
        for (const change of setMoves(item, ctx)) songFact(change.show, change.song, change.row);
        // A set with a new label on the same show: "Set 2 is now the Encore". A show with no songs has no setlist to correct.
        const show = num(after, "showId");
        const relabeled = before !== null && after !== null && show !== null && show === num(before, "showId") && num(before, "setTypeId") !== num(after, "setTypeId");
        if (relabeled && (beforeCounts.get(show) ?? 0) > 0) {
          showFact("SETLIST_CORRECTION", show, after, { refs: [{ kind: "entity", id: item.recordId }], named: [item.recordId], relabel: { setId: item.recordId, from: num(before, "setTypeId"), to: num(after, "setTypeId") } });
        }
        break;
      }
      case "Recording":
        if (before === null && after) {
          showFact("RECORDING_ADDED", num(after, "showId"), after, { refs: [{ kind: "recording", id: item.recordId }], named: [item.recordId], recordingTypeId: num(after, "recordingTypeId") });
        }
        break;
      case "BillEntry":
        for (const show of ids(num(before, "showId"), num(after, "showId"))) {
          const act = ids(num(row, "actBandId"), num(row, "actPersonId"));
          const refs: Ref[] = [...ids(num(row, "actBandId")).map((id): Ref => ({ kind: "band", id })), ...ids(num(row, "actPersonId")).map((id): Ref => ({ kind: "person", id }))];
          showFact("WHO_PLAYED", show, row, { refs, named: [...act, item.recordId] });
        }
        break;
      case "LineupEntry":
        for (const show of ids(showOfPart(ctx.before, before), showOfPart(ctx.after, after))) {
          const person = num(row, "personId");
          showFact("WHO_PLAYED", show, row, { refs: [{ kind: "lineupEntry", id: item.recordId }, ...ids(person).map((id): Ref => ({ kind: "person", id }))], named: ids(person, item.recordId) });
        }
        break;
      case "NoteAttachment": {
        const note = num(row, "noteId");
        if (note === null || !ctx.notePublic(note)) break;
        const entity = num(row, "entityId");
        if (entity === null) break;
        showFact("SHOW_NOTES", ctx.showOfEntity(entity), null, { refs: [{ kind: "entity", id: entity }], named: [entity] });
        break;
      }
      case "Note": {
        // A note's own change (its words, its mark) counts on every show it is attached to; a new note counts through its attachment.
        if (!before || !after || !ctx.notePublic(item.recordId)) break;
        if (same(before.body, after.body) && markOf(before) === markOf(after)) break;
        const attached = ctx.attachmentsOf(item.recordId);
        for (const show of ids(...attached.map((entity) => ctx.showOfEntity(entity)))) {
          const on = attached.filter((entity) => ctx.showOfEntity(entity) === show);
          showFact("SHOW_NOTES", show, null, { named: on });
        }
        break;
      }
      case "Credit": {
        const work = num(row, "workId") ?? (num(row, "versionId") === null ? null : ctx.workOfVersion(num(row, "versionId") as number));
        if (work === null) break;
        const person = num(row, "personId");
        events.push({ kind: "SONG_CREDITS", showId: null, target: work, refs: [{ kind: "work", id: work }, ...ids(person).map((id): Ref => ({ kind: "person", id }))], stored: markOf(row), named: ids(work, person, item.recordId) });
        break;
      }
      case "Citation": {
        const entity = num(row, "entityId");
        if (entity === null) break;
        const source = num(row, "sourceId");
        const recording = num(row, "recordingId");
        const refs: Ref[] = [{ kind: "entity", id: entity }, ...ids(source).map((id): Ref => ({ kind: "source", id })), ...ids(recording).map((id): Ref => ({ kind: "recording", id }))];
        const show = ctx.showOfEntity(entity);
        if (show !== null && deletedShows.has(show)) break;
        events.push({ kind: "SOURCES", showId: show, target: show === null ? entity : null, refs: show === null ? refs : [{ kind: "show", id: show }, ...refs], stored: markOf(row), named: ids(source, recording, entity) });
        break;
      }
    }
  }
  return withoutFollowingSegues(events, ctx);
}
