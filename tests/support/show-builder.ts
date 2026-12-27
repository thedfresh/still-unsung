import { query } from "./auth-fixtures";

export async function entity(kind: string, isPublic = true): Promise<number> {
  return (await query<{ id: number }>(`INSERT INTO entities (kind, "isPublic") VALUES ($1::"EntityKind", $2) RETURNING id`, [kind, isPublic]))[0].id;
}

/** Insert a row. A record table has `updatedAt`; a list table (`stamp` false) has none. */
export async function row(table: string, columns: string[], values: unknown[], stamp = true): Promise<number> {
  const names = [...columns.map((c) => `"${c}"`), ...(stamp ? ['"updatedAt"'] : [])].join(", ");
  const marks = [...values.map((_, i) => `$${i + 1}`), ...(stamp ? ["now()"] : [])].join(", ");
  return (await query<{ id: number }>(`INSERT INTO "${table}" (${names}) VALUES (${marks}) RETURNING id`, values))[0].id;
}

/** A list value that other tests may also make: take the existing one. */
export async function listValue(table: string, key: string, value: string, extra: Record<string, unknown> = {}): Promise<number> {
  const columns = [key, ...Object.keys(extra)];
  const values = [value, ...Object.values(extra)];
  const marks = values.map((_, i) => `$${i + 1}`).join(", ");
  await query(`INSERT INTO ${table} (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${marks}) ON CONFLICT DO NOTHING`, values);
  return (await query<{ id: number }>(`SELECT id FROM ${table} WHERE "${key}" = $1`, [value]))[0].id;
}

/**
 * A set type of one test's own, shown as "First set". Its name never reads as a numbered set
 * (`setNumberOf`): a random tag of digits only, "Set 21019047", would be set 21019047, and save
 * rule 9 then refuses every save of the show (HSA-348).
 */
export async function testSetType(tag: string): Promise<number> {
  return listValue("set_types", "name", `Set t${tag}`, { displayName: "First set" });
}

/** Every show has a type. The fixtures give a show "Public performance": take it, or make it. */
export async function showTypeId(): Promise<number> {
  return listValue("show_types", "name", "Public performance");
}

/** A note attached to one entity. */
export async function addNote(body: string, isPublic: boolean, entityId: number): Promise<void> {
  const id = (await query<{ id: number }>(`INSERT INTO notes (body, "isPublic", "updatedAt") VALUES ($1, $2, now()) RETURNING id`, [body, isPublic]))[0].id;
  await query(`INSERT INTO note_attachments ("noteId", "entityId") VALUES ($1, $2)`, [id, entityId]);
}

/**
 * The one builder for invented shows, sets and segments in plain SQL. The public seeds and the
 * agreement fixture all use it, so a new column or a new rule changes in one place.
 */
export interface ShowSpec {
  slug: string;
  /** Null for a show with no known year. */
  year: number | null;
  month?: number | null;
  day?: number | null;
  orderOnDate?: number | null;
  timeLabel?: string | null;
  /** A start time, "20:00". */
  scheduledTime?: string | null;
  /** "POSSIBLE" for a label's default time; CONFIRMED when left out. */
  scheduledTimeCertainty?: string;
  bandId?: number | null;
  placeId?: number | null;
  status?: string;
  isPublic?: boolean;
  legacy?: string;
}

export interface SongSpec {
  /** Null for talk or an unknown song. */
  workId: number | null;
  extent?: string;
  joins?: boolean;
  isPublic?: boolean;
  delivery?: string | null;
  /** Talk is flagged for the Complete view unless false, as the migration flags all stored talk (item 216). */
  onShowPage?: boolean;
}

/**
 * A date with no show on it. The editor refuses to save a show that shares its date with a show
 * that has no time (the order rule), and the browser tests share one database, so each seeded show
 * takes its own date. The years are old, so no other test uses them.
 */
export async function freeDate(): Promise<{ year: number; month: number; day: number }> {
  for (;;) {
    const year = 1900 + Math.floor(Math.random() * 70);
    const month = 1 + Math.floor(Math.random() * 12);
    const day = 1 + Math.floor(Math.random() * 28);
    const taken = await query(`SELECT 1 FROM shows WHERE "dateYear" = $1 AND "dateMonth" = $2 AND "dateDay" = $3`, [year, month, day]);
    if (taken.length === 0) return { year, month, day };
  }
}

export async function addShow(spec: ShowSpec): Promise<number> {
  const id = await entity("SHOW", spec.isPublic ?? true);
  await query(
    `INSERT INTO shows (id, slug, "dateYear", "dateMonth", "dateDay", "orderOnDate", "timeLabel", "scheduledTime", "bandId", "placeId", status, "legacyData", "showTypeId", "scheduledTimeCertainty", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::time, $9, $10, $11::"ShowStatus", $12, $13, $14::"Certainty", now())`,
    [
      id, spec.slug, spec.year, spec.month ?? null, spec.day ?? null, spec.orderOnDate ?? null, spec.timeLabel ?? null, spec.scheduledTime ?? null,
      spec.bandId ?? null, spec.placeId ?? null, spec.status ?? "TOOK_PLACE", spec.legacy ? JSON.stringify({ note: spec.legacy }) : null,
      await showTypeId(), spec.scheduledTimeCertainty ?? "CONFIRMED",
    ],
  );
  return id;
}

/** `position` defaults to the next free one in the show: the database refuses two sets at one position. */
export async function addSet(showId: number, setTypeId: number, position?: number, isPublic = true): Promise<number> {
  position ??= (await query<{ next: number }>(`SELECT COALESCE(MAX("position"), 0) + 1 AS next FROM sets WHERE "showId" = $1`, [showId]))[0].next;
  const id = await entity("SET", isPublic);
  await row("sets", ["id", "showId", "position", "setTypeId"], [id, showId, position, setTypeId]);
  return id;
}

export async function addSegment(setId: number, sortKey: string, song: SongSpec): Promise<number> {
  const id = await entity("SEGMENT", song.isPublic ?? true);
  await query(
    `INSERT INTO segments (id, "setId", "sortKey", "workId", extent, "joinsNext", delivery, "onShowPage", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::"Extent", $6::"Join", $7::"Delivery", $8, now())`,
    [id, setId, sortKey, song.workId, song.extent ?? "COMPLETE", song.joins ? "RUNS_INTO" : "STOPS", song.delivery ?? null, song.onShowPage ?? song.delivery === "SPOKEN"],
  );
  return id;
}

/** One set with the songs in order. Returns the set and the segment ids. */
export async function addSetlist(showId: number, setTypeId: number, songs: SongSpec[]): Promise<{ setId: number; segmentIds: number[] }> {
  const setId = await addSet(showId, setTypeId);
  const segmentIds: number[] = [];
  for (const [i, song] of songs.entries()) segmentIds.push(await addSegment(setId, String.fromCharCode(97 + i), song));
  return { setId, segmentIds };
}

/** The real "song" work kind: take the one that exists, or make it. */
export async function songWorkKind(): Promise<number> {
  await query(`INSERT INTO work_kinds (name, "tickedByDefault") VALUES ('song', true) ON CONFLICT DO NOTHING`);
  return (await query<{ id: number }>(`SELECT id FROM work_kinds WHERE name = 'song'`))[0].id;
}

/** A public song work, with a slug made from its title. */
export async function addSong(title: string): Promise<number> {
  const id = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [id, title, title.toLowerCase().replaceAll(" ", "-"), await songWorkKind()]);
  return id;
}
