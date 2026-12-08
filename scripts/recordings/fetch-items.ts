import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { archiveFieldsOf, lengthFromFiles } from "./proposals.ts";
import { buildFile, type Corrections, type RawItem } from "./archive-items.ts";

// Usage: npm run recordings:fetch (see README.md in this folder)
// HSA-213 (data-model item 155): fetches every item of the Live Music Archive's RobertHunter and
// Dinosaurs collections, with Relisten's view of each (Relisten has no Dinosaurs), and writes the private recordings data file
// (RECORDINGS_FILE). Every response is cached in RECORDINGS_CACHE_DIR, so a rerun is cheap and
// makes no request it has made before. Run by hand, never in CI. Changes no database.

const outFile = process.env.RECORDINGS_FILE;
const cacheDir = process.env.RECORDINGS_CACHE_DIR;
if (!outFile || !cacheDir) throw new Error("Set RECORDINGS_FILE and RECORDINGS_CACHE_DIR, and optionally RECORDINGS_CORRECTIONS_FILE (see scripts/recordings/README.md).");
await mkdir(cacheDir, { recursive: true });

const HEADERS = { "User-Agent": "still-unsung-recordings-fetch/1.0 (one pass, cached)" };
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let requests = 0;

/** A JSON response, from the cache or the network (one request a second at most). */
async function cachedJson<T>(name: string, url: string, fresh = false): Promise<T> {
  const file = path.join(cacheDir as string, `${name.replace(/[^\w.-]/g, "_")}.json`);
  try {
    if (fresh) throw new Error("fetch again");
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    await pause(1000);
    requests += 1;
    const response = await fetch(url, { headers: HEADERS });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    const body = (await response.json()) as T;
    await writeFile(file, JSON.stringify(body));
    return body;
  }
}

// 1. Every item in each collection (one search each, always fresh: the collections still grow).
const COLLECTIONS = ["RobertHunter", "Dinosaurs"];
const collectionOf = new Map<string, string>();
for (const collection of COLLECTIONS) {
  const search = new URL("https://archive.org/advancedsearch.php");
  search.searchParams.set("q", `collection:${collection}`);
  search.searchParams.append("fl[]", "identifier");
  search.searchParams.set("rows", "5000");
  search.searchParams.set("output", "json");
  const found = await cachedJson<{ response: { numFound: number; docs: Array<{ identifier: string }> } }>(`archive-search-${collection}`, search.toString(), true);
  if (found.response.docs.length !== found.response.numFound) throw new Error(`${collection}: the search reported ${found.response.numFound} items but returned ${found.response.docs.length}.`);
  // An item in both collections counts once, under the first.
  for (const { identifier } of found.response.docs) if (!collectionOf.has(identifier)) collectionOf.set(identifier, collection);
}
const identifiers = [...collectionOf.keys()].sort();

// 2. Relisten's sources, by archive identifier.
type RelistenSource = NonNullable<RawItem["relisten"]> & { upstream_identifier?: string };
const relisten = new Map<string, RelistenSource>();
const base = "https://api.relisten.net/api/v2/artists/robert-hunter";
const years = await cachedJson<Array<{ year: string }>>("relisten-years", `${base}/years`);
for (const { year } of years) {
  const shows = await cachedJson<{ shows: Array<{ display_date: string }> }>(`relisten-year-${year}`, `${base}/years/${year}`);
  for (const show of shows.shows) {
    const detail = await cachedJson<{ sources: RelistenSource[] }>(`relisten-show-${show.display_date}`, `${base}/shows/${show.display_date}`);
    for (const source of detail.sources) if (source.upstream_identifier) relisten.set(source.upstream_identifier, source);
  }
}

// 3. Each item's archive metadata, and its files when Relisten gives no running time.
const raws: RawItem[] = [];
for (const identifier of identifiers) {
  const meta = await cachedJson<{ result?: Record<string, unknown> }>(`archive-meta-${identifier}`, `https://archive.org/metadata/${encodeURIComponent(identifier)}/metadata`);
  const source = relisten.get(identifier);
  let filesLengthSeconds: number | null = null;
  if (!source?.duration) {
    const files = await cachedJson<{ result?: Array<{ format?: string; length?: string }> }>(`archive-files-${identifier}`, `https://archive.org/metadata/${encodeURIComponent(identifier)}/files`);
    filesLengthSeconds = lengthFromFiles(files.result ?? []);
  }
  raws.push({
    identifier,
    collection: collectionOf.get(identifier) as string,
    archive: archiveFieldsOf(meta.result ?? {}),
    relisten: source
      ? { source: source.source, lineage: source.lineage, taper: source.taper, transferrer: source.transferrer, flac_type: source.flac_type, is_soundboard: source.is_soundboard, duration: source.duration }
      : undefined,
    filesLengthSeconds,
  });
}

// 4. The user's corrections and exclusions (optional; the check page exports them).
const correctionsFile = process.env.RECORDINGS_CORRECTIONS_FILE;
const corrections = correctionsFile ? (JSON.parse(await readFile(correctionsFile, "utf8")) as Corrections) : {};

const file = buildFile(raws, identifiers.length, corrections);
const listed = file.items.length + file.excluded.length;
if (listed !== file.collectionCount) throw new Error(`The search reported ${file.collectionCount} items but the file lists ${listed}.`);
await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, `${JSON.stringify(file, null, 1)}\n`);

const count = (test: (item: (typeof file.items)[number]) => boolean) => file.items.filter(test).length;
console.log(
  [
    `${file.items.length} items, ${file.excluded.length} excluded (${requests} new requests), written to ${outFile}`,
    `by collection: ${COLLECTIONS.map((c) => `${c} ${count((i) => i.collection === c)}`).join(", ")}`,
    `corrected: ${count((i) => i.corrected.length > 0)}`,
    `in Relisten: ${count((i) => i.inRelisten)}; with a shn ID: ${count((i) => i.shnId !== null)}; 24-bit copies paired: ${count((i) => i.copyOf !== null)}`,
    `recordings (items less paired copies): ${count((i) => i.copyOf === null)}; marked early or late: ${count((i) => i.timeOfDay !== null)}`,
    `no type: ${count((i) => i.type === null)}; no source: ${count((i) => i.source === null)}`,
    `undecided pairs: ${file.undecidedPairs.length}; shn IDs on more than one item: ${file.sharedShnIds.length}; name date differs: ${count((i) => i.nameDate !== null)}`,
  ].join("\n"),
);
