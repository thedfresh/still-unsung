import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { lengthFromFiles, placeBySetlist, proposeForShow, timeOfDayOf, type ArchiveItem, type ReportedRecording, type ShowCandidates, type SourceType, type Video } from "./proposals.ts";

// Usage: npm run recordings:propose
// HSA-213 (data-model item 118): proposes recordings for the user's review (HSA-214). Reads the
// imported shows (DATABASE_URL) and the old links the import listed (IMPORT_OUTPUT_DIR/
// candidates-recordings.csv), checks each against archive.org and YouTube, searches the archive
// by date for items no old link names, and writes IMPORT_OUTPUT_DIR/recordings-proposals.json.
// Archive metadata is cached in IMPORT_OUTPUT_DIR/archive-cache/, so a rerun is cheap. Changes no
// database: approved proposals go into RECORDINGS in the private reviewed list by hand.

const outputDir = process.env.IMPORT_OUTPUT_DIR;
const databaseUrl = process.env.DATABASE_URL;
if (!outputDir || !databaseUrl) throw new Error("Set DATABASE_URL and IMPORT_OUTPUT_DIR (see .env.example).");
const cacheDir = path.join(outputDir, "archive-cache");
await mkdir(cacheDir, { recursive: true });

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Reads a CSV line written by the import's csvLine (quoted fields, doubled quotes). */
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(field);
      field = "";
    } else field += ch;
  }
  out.push(field);
  return out;
}

/** An archive item's metadata, from the cache or the API (one request a second at most). */
async function archiveItem(identifier: string, foundBy: ArchiveItem["foundBy"]): Promise<ArchiveItem> {
  const cached = path.join(cacheDir, `${identifier.replace(/[^\w.-]/g, "_")}.json`);
  let meta: Record<string, unknown> | null = null;
  try {
    meta = JSON.parse(await readFile(cached, "utf8")) as Record<string, unknown>;
  } catch {
    await pause(1000);
    const response = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}/metadata`);
    const body = (await response.json()) as { result?: Record<string, unknown> };
    meta = body.result ?? {};
    await writeFile(cached, JSON.stringify(meta));
  }
  const text = (key: string) => {
    const value = meta?.[key];
    return Array.isArray(value) ? value.join("; ") : typeof value === "string" ? value : undefined;
  };
  const format = meta?.format;
  return {
    identifier,
    exists: Object.keys(meta ?? {}).length > 0,
    foundBy,
    date: text("date"),
    title: text("title"),
    source: text("source"),
    lineage: text("lineage"),
    taper: text("taper"),
    transferer: text("transferer"),
    addeddate: text("addeddate"),
    format: Array.isArray(format) ? (format as string[]) : typeof format === "string" ? [format] : [],
  };
}

/** An item's file list (cached like the metadata). */
async function filesOf(identifier: string): Promise<Array<{ title?: string; format?: string; length?: string }>> {
  const cached = path.join(cacheDir, `${identifier.replace(/[^\w.-]/g, "_")}.files.json`);
  let files: Array<{ title?: string; format?: string; length?: string }>;
  try {
    files = JSON.parse(await readFile(cached, "utf8")) as typeof files;
  } catch {
    await pause(1000);
    const body = (await (await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}/files`)).json()) as { result?: typeof files };
    files = body.result ?? [];
    await writeFile(cached, JSON.stringify(files));
  }
  return files;
}

/** An item's track titles, from its files. */
async function trackTitles(identifier: string): Promise<string[]> {
  const files = await filesOf(identifier);
  return [...new Set(files.map((file) => file.title).filter((title): title is string => Boolean(title)))];
}

/** A YouTube video's title through oEmbed; a gone or private video has none. */
async function video(id: string): Promise<Video> {
  await pause(500);
  const response = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`);
  if (!response.ok) return { id, title: "", exists: false };
  const body = (await response.json()) as { title?: string };
  return { id, title: body.title ?? "", exists: true };
}

/** Every archive item of Hunter and his bands, by date (one search). */
async function archiveByDate(): Promise<Map<string, string[]>> {
  const query = '(collection:RobertHunter OR creator:("Robert Hunter") OR (collection:etree AND creator:(Dinosaurs OR Comfort OR Roadhog)))';
  const url = new URL("https://archive.org/advancedsearch.php");
  url.searchParams.set("q", query);
  url.searchParams.append("fl[]", "identifier");
  url.searchParams.append("fl[]", "date");
  url.searchParams.set("rows", "5000");
  url.searchParams.set("output", "json");
  const body = (await (await fetch(url)).json()) as { response: { docs: Array<{ identifier: string; date?: string }> } };
  const byDate = new Map<string, string[]>();
  for (const doc of body.response.docs) {
    const day = (doc.date ?? "").slice(0, 10);
    if (day) byDate.set(day, [...(byDate.get(day) ?? []), doc.identifier]);
  }
  return byDate;
}

// The imported shows: old event ID, date, and a label (place and band).
const pool = new pg.Pool({ connectionString: databaseUrl });
const { rows: showRows } = await pool.query<{ event_id: string; y: number | null; m: number | null; d: number | null; time: string | null; place: string | null; band: string | null }>(`
  SELECT substring(s."legacyId" from 'events:(\\d+)') AS event_id, s."dateYear" AS y, s."dateMonth" AS m, s."dateDay" AS d, s."timeLabel" AS time,
         (SELECT n.name FROM place_names n WHERE n."placeId" = s."placeId" ORDER BY n.position DESC LIMIT 1) AS place,
         (SELECT b.name FROM bands b WHERE b.id = s."bandId") AS band
  FROM shows s WHERE s."legacyId" ~ '^events:\\d+$'`);
// Each show's setlist (work titles in order), to place an item on a date with two shows.
const { rows: setlistRows } = await pool.query<{ event_id: string; title: string }>(`
  SELECT substring(sh."legacyId" from 'events:(\\d+)') AS event_id, w.title
  FROM segments g JOIN sets s ON s.id = g."setId" JOIN shows sh ON sh.id = s."showId" JOIN works w ON w.id = g."workId"
  WHERE sh."legacyId" ~ '^events:\\d+$'`);
const setlistOf = new Map<number, string[]>();
for (const row of setlistRows) setlistOf.set(Number(row.event_id), [...(setlistOf.get(Number(row.event_id)) ?? []), row.title]);
await pool.end();
const pad = (n: number) => String(n).padStart(2, "0");
const shows = new Map(
  showRows.map((row) => {
    const date = [row.y, row.m, row.d].filter((part): part is number => part !== null).map((part, i) => (i === 0 ? String(part) : pad(part))).join("-");
    const time = /early/i.test(row.time ?? "") ? ("early" as const) : /late/i.test(row.time ?? "") ? ("late" as const) : null;
    return [Number(row.event_id), { date, time, label: [date, row.time, row.place, row.band].filter(Boolean).join(" · ") }];
  }),
);

// The old links, by old event.
const csv = (await readFile(path.join(outputDir, "candidates-recordings.csv"), "utf8")).split("\n").filter(Boolean);
const header = parseCsvLine(csv[0]);
const col = (name: string) => header.indexOf(name);
const byEvent = new Map<number, { lma: Set<string>; youtube: Set<string>; types: Set<string>; other: Set<string> }>();
const oldDescriptionOf = new Map<string, string>();
const oldTaperOf = new Map<string, string>();
const oldLengthOf = new Map<string, number>();
for (const line of csv.slice(1)) {
  const cells = parseCsvLine(line);
  const eventId = Number(cells[col("oldEventId")]);
  const entry = byEvent.get(eventId) ?? { lma: new Set(), youtube: new Set(), types: new Set(), other: new Set() };
  const system = cells[col("linkSystem")];
  const value = cells[col("value")];
  if (system === "Live Music Archive" && value) {
    entry.lma.add(value);
    if (cells[col("description")]) oldDescriptionOf.set(value, cells[col("description")]);
    if (cells[col("taper")]) oldTaperOf.set(value, cells[col("taper")]);
    if (Number(cells[col("lengthMinutes")]) > 0) oldLengthOf.set(value, Number(cells[col("lengthMinutes")]));
  }
  if (system === "YouTube" && value) entry.youtube.add(value);
  if (system && system !== "Live Music Archive" && system !== "YouTube") entry.other.add(system);
  if (cells[col("recordingType")]) entry.types.add(cells[col("recordingType")]);
  byEvent.set(eventId, entry);
}

// Old recordings with no link at all that the old site knew only from a report (LEGACY_DATABASE_URL).
const reportedByEvent = new Map<number, ReportedRecording[]>();
if (process.env.LEGACY_DATABASE_URL) {
  const legacy = new pg.Pool({ connectionString: process.env.LEGACY_DATABASE_URL, options: "-c default_transaction_read_only=on" });
  const { rows } = await legacy.query<{ event_id: number; type: string | null; description: string }>(`
    SELECT r.event_id, t.name AS type, r.description FROM recordings r LEFT JOIN recording_types t ON t.id = r.recording_type_id
    WHERE coalesce(r.shn_id, '') || coalesce(r.lma_identifier, '') || coalesce(r.lossless_legs_id, '') || coalesce(r.youtube_video_id, '') || coalesce(r.url, '') = ''
      AND NOT EXISTS (SELECT 1 FROM links l WHERE l.recording_id = r.id)
      AND r.description ~* 'circulat|reported|exists'`);
  await legacy.end();
  for (const row of rows) {
    const type = (["SBD", "Aud", "FM", "Matrix", "Video"] as const).find((t) => t.toLowerCase() === (row.type ?? "").toLowerCase()) ?? null;
    const inCirculation = /reportedly circulates|\bcirculates\b/i.test(row.description) && !/not circulat|does not circ|not in circulation/i.test(row.description);
    reportedByEvent.set(row.event_id, [...(reportedByEvent.get(row.event_id) ?? []), { type: type as SourceType | null, text: row.description, inCirculation }]);
  }
}

const dated = await archiveByDate();
const showsOnDate = new Map<string, number>();
for (const show of shows.values()) showsOnDate.set(show.date, (showsOnDate.get(show.date) ?? 0) + 1);
const candidates: ShowCandidates[] = [];
for (const [eventId, show] of shows) {
  const old = byEvent.get(eventId);
  const searched = show.date.length === 10 ? (dated.get(show.date) ?? []) : [];
  const unnamed = searched.filter((id) => !old?.lma.has(id));
  const reported = reportedByEvent.get(eventId) ?? [];
  if (!old && unnamed.length === 0 && reported.length === 0) continue;
  const items: ArchiveItem[] = [];
  for (const id of old?.lma ?? []) {
    items.push({ ...(await archiveItem(id, "old link")), oldDescription: oldDescriptionOf.get(id), oldTaper: oldTaperOf.get(id), oldLengthMinutes: oldLengthOf.get(id) });
  }
  for (const id of unnamed) items.push(await archiveItem(id, "date search"));
  // Each live item's running time, from its audio files.
  for (const item of items) if (item.exists) item.lengthSeconds = lengthFromFiles(await filesOf(item.identifier)) ?? undefined;
  const videos: Video[] = [];
  for (const id of old?.youtube ?? []) videos.push(await video(id));
  const sharesDate = show.date.length === 10 && (showsOnDate.get(show.date) ?? 0) > 1;
  if (sharesDate) {
    // Place each unmarked item by its tracks against the setlists of the shows on this date.
    const sameDay = new Map([...shows].filter(([, other]) => other.date === show.date).map(([id]) => [id, setlistOf.get(id) ?? []]));
    for (const item of items) {
      if (!item.exists || timeOfDayOf(item) !== null) continue;
      item.tracks = await trackTitles(item.identifier);
      item.placedAt = placeBySetlist(item.tracks, sameDay);
    }
  }
  candidates.push({ eventId, date: show.date, label: show.label, oldTypes: [...(old?.types ?? [])], timeOfDay: show.time, sharesDate, items, videos, reported });
  process.stdout.write(".");
}
// Nothing to decide, so not listed: a show with no old link whose found items all belong to the
// other show that night, and a show whose old links are only etree or Lossless Legs (user,
// 2026-11-30: those are left out; they name no archive item or video).
const proposals = candidates
  .map(proposeForShow)
  .filter((p) => {
    if (p.recordings.length > 0) return true;
    const old = byEvent.get(p.eventId);
    return old !== undefined && (old.lma.size > 0 || old.youtube.size > 0);
  })
  .sort((a, b) => a.date.localeCompare(b.date));
const clean = proposals.filter((p) => p.group === "clean");
await writeFile(
  path.join(outputDir, "recordings-proposals.json"),
  `${JSON.stringify({ written: new Date().toISOString(), shows: proposals.length, clean: clean.length, needsALook: proposals.length - clean.length, proposals }, null, 1)}\n`,
);
console.log(`\n${proposals.length} shows: ${clean.length} clean, ${proposals.length - clean.length} need a look. Written to ${path.join(outputDir, "recordings-proposals.json")}`);
