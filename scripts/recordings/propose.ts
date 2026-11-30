import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { placeBySetlist, proposeForShow, timeOfDayOf, type ArchiveItem, type ShowCandidates, type Video } from "./proposals.ts";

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

/** An item's track titles, from its files (cached like the metadata). */
async function trackTitles(identifier: string): Promise<string[]> {
  const cached = path.join(cacheDir, `${identifier.replace(/[^\w.-]/g, "_")}.files.json`);
  let files: Array<{ title?: string; format?: string }>;
  try {
    files = JSON.parse(await readFile(cached, "utf8")) as typeof files;
  } catch {
    await pause(1000);
    const body = (await (await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}/files`)).json()) as { result?: typeof files };
    files = body.result ?? [];
    await writeFile(cached, JSON.stringify(files));
  }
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
for (const line of csv.slice(1)) {
  const cells = parseCsvLine(line);
  const eventId = Number(cells[col("oldEventId")]);
  const entry = byEvent.get(eventId) ?? { lma: new Set(), youtube: new Set(), types: new Set(), other: new Set() };
  const system = cells[col("linkSystem")];
  const value = cells[col("value")];
  if (system === "Live Music Archive" && value) {
    entry.lma.add(value);
    if (cells[col("description")]) oldDescriptionOf.set(value, cells[col("description")]);
  }
  if (system === "YouTube" && value) entry.youtube.add(value);
  if (system && system !== "Live Music Archive" && system !== "YouTube") entry.other.add(system);
  if (cells[col("recordingType")]) entry.types.add(cells[col("recordingType")]);
  byEvent.set(eventId, entry);
}

const dated = await archiveByDate();
const showsOnDate = new Map<string, number>();
for (const show of shows.values()) showsOnDate.set(show.date, (showsOnDate.get(show.date) ?? 0) + 1);
const candidates: ShowCandidates[] = [];
for (const [eventId, show] of shows) {
  const old = byEvent.get(eventId);
  const searched = show.date.length === 10 ? (dated.get(show.date) ?? []) : [];
  const unnamed = searched.filter((id) => !old?.lma.has(id));
  if (!old && unnamed.length === 0) continue;
  const items: ArchiveItem[] = [];
  for (const id of old?.lma ?? []) items.push({ ...(await archiveItem(id, "old link")), oldDescription: oldDescriptionOf.get(id) });
  for (const id of unnamed) items.push(await archiveItem(id, "date search"));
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
  candidates.push({ eventId, date: show.date, label: show.label, oldTypes: [...(old?.types ?? [])], timeOfDay: show.time, sharesDate, items, videos });
  process.stdout.write(".");
}
// A show with no old link whose found items all belong to the other show that night: nothing to
// decide. A show whose old links are only etree or Lossless Legs says so.
const proposals = candidates
  .map(proposeForShow)
  .filter((p) => p.recordings.length > 0 || byEvent.has(p.eventId))
  .map((p) => {
    const old = byEvent.get(p.eventId);
    if (p.recordings.length === 0 && old && old.lma.size === 0 && old.youtube.size === 0) {
      p.reasons.push(`the old site's only links are ${[...old.other].sort().join(" and ")}, which name no archive item`);
    }
    return p;
  })
  .sort((a, b) => a.date.localeCompare(b.date));
const clean = proposals.filter((p) => p.group === "clean");
await writeFile(
  path.join(outputDir, "recordings-proposals.json"),
  `${JSON.stringify({ written: new Date().toISOString(), shows: proposals.length, clean: clean.length, needsALook: proposals.length - clean.length, proposals }, null, 1)}\n`,
);
console.log(`\n${proposals.length} shows: ${clean.length} clean, ${proposals.length - clean.length} need a look. Written to ${path.join(outputDir, "recordings-proposals.json")}`);
