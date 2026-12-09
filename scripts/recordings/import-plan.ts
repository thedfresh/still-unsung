import { readJsonFile } from "../import-legacy/read-json-file.ts";
import type { ArchiveItemEntry, RecordingsFile } from "./archive-items.ts";

// HSA-465 (data-model item 155): which archive item becomes which recording of which show. Pure
// logic, no database and no network: the import (`step-recordings.ts`) loads the shows and writes
// what this plan says. The private data file's shape is in `archive-items.ts`.

/** A show the items can attach to: its date as text, which show of the night it is, and its band. */
export interface ShowForItems {
  id: number;
  /** The show's old ID ("events:539"): a correction names the shows an item covers by it. */
  legacyId: string | null;
  /** YYYY, YYYY-MM or YYYY-MM-DD, as far as the show's date is known. */
  date: string;
  /** "early" or "late" when the show is marked so; null otherwise. */
  timeOfDay: "early" | "late" | null;
  /** True for a show of the band Dinosaurs. */
  dinosaurs: boolean;
  /** True for a show of a band that is not one of Hunter's (a guest appearance). */
  guest: boolean;
}

/** One recording to make: its main archive item, the second link of a 16/24-bit pair, and its facts. */
export interface PlannedRecording {
  showId: number;
  collection: string;
  /** The main archive item first; the second item of a 16/24-bit pair after it. */
  identifiers: string[];
  type: ArchiveItemEntry["type"];
  source: string | null;
  /** The people the file names as tapers, one name each. */
  tapers: string[];
  /** The etree source numbers to link: none for a number that more than one item gives. */
  shnIds: string[];
}

export interface ItemPlan {
  recordings: PlannedRecording[];
  /** RobertHunter items whose date matches no show. */
  noShow: ArchiveItemEntry[];
  /** Items on a date with several shows that do not say which show they are. */
  unplaced: Array<{ item: ArchiveItemEntry; reason: string }>;
  /** Items whose name gives another full date than the item's date. */
  nameDate: ArchiveItemEntry[];
}

/** "early" or "late" for a show's time label; null for any other label. */
export function timeOfDayOfLabel(label: string | null): "early" | "late" | null {
  if (/early/i.test(label ?? "")) return "early";
  if (/late/i.test(label ?? "")) return "late";
  return null;
}

type Placement = { shows: ShowForItems[] } | { skip: true } | { noShow: true } | { unplaced: string };

/**
 * The shows of an item: its date and band group first, then early or late on a date with several
 * shows. An item that covers several shows of the night goes to each of them (user, 2026-12-08).
 */
function placeItem(item: ArchiveItemEntry, shows: ShowForItems[]): Placement {
  const onDate = shows.filter((show) => show.date === item.date);
  // The user named the item's shows: exactly those, when every one is on the item's date. A named
  // show may be of either band: the archive files some Dinosaurs tapes under Hunter's name
  // (user, 2026-12-09).
  if (item.shows.length > 0) {
    const named = onDate.filter((show) => show.legacyId !== null && item.shows.includes(show.legacyId));
    return named.length === item.shows.length ? { shows: named } : { unplaced: `the item names ${item.shows.length} shows, and ${named.length} of them are on its date` };
  }
  // Otherwise a Dinosaurs item comes in only on a Dinosaurs show; a Robert Hunter item never takes one.
  const isDinosaurs = item.collection === "Dinosaurs";
  const ofCollection = onDate.filter((show) => show.dinosaurs === isDinosaurs);
  // A Robert Hunter item is a tape of Hunter's own set: it takes a guest appearance (another
  // band's show) only on a night with no show of Hunter's own.
  const own = ofCollection.filter((show) => !show.guest);
  const candidates = own.length > 0 ? own : ofCollection;
  if (candidates.length === 0) return isDinosaurs ? { skip: true } : { noShow: true };
  if (candidates.length === 1 || item.coversSeveralShows) return { shows: candidates };
  if (item.timeOfDay === null) return { unplaced: `${candidates.length} shows on the date, and the item does not say which` };
  const marked = candidates.filter((show) => show.timeOfDay === item.timeOfDay);
  return marked.length === 1 ? { shows: marked } : { unplaced: `the item says ${item.timeOfDay}, and ${marked.length} of the ${candidates.length} shows on the date are marked so` };
}

/**
 * The recordings of the data file (rule of item 155): one for each item in `items` that is not the
 * second link of another. The items in `excluded` and `undecidedPairs` make nothing and are not
 * listed. An etree link needs a number that no other item gives (`sharedShnIds`). An item that
 * covers several shows makes one recording on each show, each with the same links (user, 2026-12-08).
 */
export function planRecordings(file: RecordingsFile, shows: ShowForItems[]): ItemPlan {
  const shared = new Set(file.sharedShnIds.map((entry) => entry.shnId));
  const known = new Set(file.items.map((item) => item.identifier));
  const copiesOf = new Map<string, ArchiveItemEntry[]>();
  for (const item of file.items) {
    // A copy whose main item is not in the file is its own recording: nothing is lost.
    if (item.copyOf !== null && known.has(item.copyOf)) copiesOf.set(item.copyOf, [...(copiesOf.get(item.copyOf) ?? []), item]);
  }
  const plan: ItemPlan = { recordings: [], noShow: [], unplaced: [], nameDate: [] };
  for (const item of file.items) {
    if (item.copyOf !== null && known.has(item.copyOf)) continue;
    const placed = placeItem(item, shows);
    if ("skip" in placed) continue;
    if ("noShow" in placed) {
      plan.noShow.push(item);
      continue;
    }
    if ("unplaced" in placed) {
      plan.unplaced.push({ item, reason: placed.unplaced });
      continue;
    }
    const items = [item, ...(copiesOf.get(item.identifier) ?? [])];
    const shnIds = [...new Set(items.flatMap((one) => (one.shnId !== null && !shared.has(one.shnId) ? [one.shnId] : [])))];
    for (const show of placed.shows) {
      plan.recordings.push({
        showId: show.id,
        collection: item.collection,
        identifiers: items.map((one) => one.identifier),
        type: item.type,
        source: item.source,
        tapers: item.tapers,
        shnIds,
      });
    }
    if (item.nameDate !== null) plan.nameDate.push(item);
  }
  return plan;
}

/** Read the private data file named by IMPORT_RECORDINGS_FILE, or null when the setting is empty. */
export async function readRecordingsFile(file: string | null): Promise<RecordingsFile | null> {
  if (!file) return null;
  return parseRecordingsFile(await readJsonFile("IMPORT_RECORDINGS_FILE", file), file);
}

/** Check the parts of the file the import reads; the fetch script wrote the rest. */
export function parseRecordingsFile(value: unknown, file = "the recordings file"): RecordingsFile {
  const data = value as Partial<RecordingsFile> | null;
  if (!data || !Array.isArray(data.items) || !Array.isArray(data.sharedShnIds)) {
    throw new Error(`${file} is not a recordings file: it needs "items" and "sharedShnIds".`);
  }
  for (const item of data.items) {
    if (typeof item?.identifier !== "string" || typeof item.collection !== "string" || typeof item.date !== "string") {
      throw new Error(`${file}: an item has no identifier, collection or date.`);
    }
  }
  // A file written before items could name their shows has no "shows": no item names any.
  const items = data.items.map((item) => ({ ...item, shows: Array.isArray(item.shows) ? item.shows : [] }));
  return { excluded: [], undecidedPairs: [], credit: "", collectionCount: data.items.length, ...data, items } as RecordingsFile;
}
