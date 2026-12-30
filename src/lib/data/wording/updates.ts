/**
 * The short line beside a show on the updates page (data-model item 220): the site makes it from
 * the stored change; nobody writes it. Setlist corrections name the songs and what happened to
 * them, up to three, or give a count. Date and venue corrections give the old and the new value.
 * A recording names the recording. Pure: no database.
 */
import { publicDate, type DateParts } from "./dates";
import { capitalize } from "./review";
import { recordingTypeName } from "./show-page";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { dateWithTime } from "./times";
import type { UpdateKind } from "@/lib/updates/updates-view";

/** What happened to one song of a setlist, or to the label of a set. */
export type SongChange =
  | { action: "added"; title: string; set: string }
  | { action: "removed"; title: string; set: string }
  | { action: "replaced"; title: string; oldTitle: string; set: string }
  | { action: "moved"; title: string; set: string }
  | { action: "reordered"; title: string; set: string }
  | { action: "segue"; title: string; set: string }
  | { action: "corrected"; title: string; set: string }
  /** A set with a new label; null for a label that is not known any more. It is not a song. */
  | { action: "relabeled"; oldSet: string | null; set: string | null };

/** The title of a song with no known work. */
export const UNKNOWN_SONG = "an unknown song";

/** The most songs a line names; a larger rework is a count. */
const MOST_NAMED = 3;

const quoted = (title: string): string => (title === UNKNOWN_SONG ? title : `“${title}”`);
/** " to Second set", or nothing for a show's one plain set. */
const toSet = (set: string): string => (set ? ` to ${set}` : "");
const inSet = (set: string): string => (set ? ` in ${set}` : "");
const fromSet = (set: string): string => (set ? ` from ${set}` : "");

function songLine(change: SongChange): string {
  switch (change.action) {
    case "added":
      return `Added ${quoted(change.title)}${toSet(change.set)}`;
    case "removed":
      return `Removed ${quoted(change.title)}${fromSet(change.set)}`;
    case "replaced":
      return `Changed ${quoted(change.oldTitle)} to ${quoted(change.title)}${inSet(change.set)}`;
    case "moved":
      return `Moved ${quoted(change.title)}${toSet(change.set)}`;
    case "reordered":
      return `Moved ${quoted(change.title)}${inSet(change.set)}`;
    case "segue":
      return `Changed the segue after ${quoted(change.title)}`;
    case "corrected":
      return `Corrected ${quoted(change.title)}${inSet(change.set)}`;
    case "relabeled":
      if (!change.set) return `${change.oldSet || "The set"} is now a plain set`;
      return change.oldSet ? `${change.oldSet} is now ${change.set}` : `Set is now labeled ${change.set}`;
  }
}

/**
 * The line of a setlist correction: up to three songs by name, in order ("Added “Doin' That Rag”
 * to Second set; Removed “Sugaree”"), or a count for a larger rework ("9 songs changed"). A
 * change whose names are not known any more (a song is null) makes the line a count. A set's new
 * label is counted apart, never as a song: "9 songs changed; 1 set relabeled".
 */
export function setlistCorrectionLine(changes: ReadonlyArray<SongChange | null>): string {
  const named = changes.filter((change): change is SongChange => change !== null && !(change.action === "relabeled" && (change.oldSet === null || change.set === null)));
  if (named.length === changes.length && named.length > 0 && named.length <= MOST_NAMED) return named.map(songLine).join("; ");
  const sets = changes.filter((change) => change?.action === "relabeled").length;
  const songs = changes.length - sets;
  const parts = [songs > 0 ? `${songs} ${songs === 1 ? "song" : "songs"} changed` : null, sets > 0 ? `${sets} ${sets === 1 ? "set" : "sets"} relabeled` : null];
  return parts.filter((part) => part !== null).join("; ");
}

/** The parts of a show that a date and venue correction reads. */
export interface DateVenueParts {
  date: DateParts;
  /** The venue's name; null for no venue. */
  place: string | null;
  /** The show has a venue, but its name is not known any more: a later change merged it away. */
  placeUnknown?: boolean;
  /** The town above the venue, to tell two venues of one name apart ("Keystone, Berkeley"); null for none. */
  town?: string | null;
  status: string;
}

/** The date in words with no doubt mark: a change of certainty alone does not move a date (item 217). */
const dateText = (date: DateParts): string => publicDate({ ...date, dateCertainty: "CONFIRMED" }).text;

/** True when the date itself moved: the day, the range or the date as written. A change of certainty alone is not a move. */
export function dateMoved(before: DateParts, after: DateParts): boolean {
  return dateText(before) !== dateText(after);
}

/** The status words of a canceled show; null when the change neither cancels nor restores the show. */
export function canceledWords(before: string, after: string): string | null {
  if (after === before) return null;
  if (after === "CANCELED") return "Show canceled";
  if (before === "CANCELED") return "No longer canceled";
  return null;
}

/** A venue in a line: its name, with its town when the other venue has the same name. */
function venueWords(parts: DateVenueParts, other: DateVenueParts): string {
  return parts.place === other.place && parts.town ? `${parts.place}, ${parts.town}` : (parts.place ?? "");
}

/**
 * The line of a date and venue correction, from the parts that changed: "Date moved from May 6,
 * 1979 to May 7, 1979; Venue changed from A to B". `placeChanged` says the venue changed. Two
 * venues of one name are told apart by their towns: "Venue changed from Keystone, Berkeley to
 * Keystone, Palo Alto". "Venue changed" alone, when a name is not known any more or the two read the same.
 */
export function dateVenueLine(before: DateVenueParts, after: DateVenueParts, placeChanged: boolean): string | null {
  const parts: string[] = [];
  if (dateMoved(before.date, after.date)) parts.push(`Date moved from ${publicDate(before.date).text} to ${publicDate(after.date).text}`);
  if (placeChanged) {
    const [from, to] = [venueWords(before, after), venueWords(after, before)];
    if (before.placeUnknown || after.placeUnknown || (from === to && from !== "")) parts.push("Venue changed");
    else if (before.place && after.place) parts.push(`Venue changed from ${from} to ${to}`);
    else if (after.place) parts.push(`Venue added: ${after.place}`);
    else parts.push("Venue removed");
  }
  const status = canceledWords(before.status, after.status);
  if (status) parts.push(status);
  return parts.length > 0 ? parts.join("; ") : null;
}

/**
 * The line of recordings added to one show: one by its type, in the words the show page gives a
 * screen reader beside the type's badge ("Audience recording"); more as a count ("2 recordings").
 */
export function recordingsLine(types: ReadonlyArray<string | null>): string {
  if (types.length !== 1) return `${types.length} recordings`;
  return types[0] ? capitalize(recordingTypeName(types[0])) : "Recording";
}

/** The Recent updates page's title (HSA-655). */
export const UPDATES_TITLE = "Recent updates";

/** The page's description for search engines and shared links. */
export const UPDATES_DESCRIPTION = "What changed in the Robert Hunter archive lately: new shows and setlists, corrections and recordings, newest first.";

/** The line under the title. */
export const UPDATES_INTRO = "Corrections and additions to the archive, newest first. Each show links to its page.";

/** The link to the feed, and what follows it (item 227: one entry for each day with a change). */
export const UPDATES_FEED_LINK = "RSS feed";
export const UPDATES_FEED_NOTE = " of these updates, one entry for each finished day.";

/** The heading of the counted types. */
export const UPDATES_COUNTED_HEADING = "Other changes";

/** The words of each type of change: its heading on the page and its choice in the contents filter. */
export const UPDATE_KIND_WORDS: Readonly<Record<UpdateKind, string>> = {
  NEW_DATE: "New dates",
  NEW_SETLIST: "New setlists",
  SETLIST_CORRECTION: "Setlist corrections",
  DATE_VENUE_CORRECTION: "Date and venue corrections",
  RECORDING_ADDED: "Recordings added",
  START_TIME: "Start times",
  WHO_PLAYED: "Who played",
  SHOW_NOTES: "Show notes",
  SONG_CREDITS: "Song credits",
  SOURCES: "Sources",
};

/** The words of one change of each type in a row of "Recently updated" on the home page (HSA-667), the one that says most first. */
const UPDATE_ROW_WORDS: Readonly<Record<UpdateKind, string>> = {
  NEW_DATE: "New date",
  NEW_SETLIST: "New setlist",
  SETLIST_CORRECTION: "Setlist corrected",
  DATE_VENUE_CORRECTION: "Date or venue corrected",
  RECORDING_ADDED: "Recording added",
  START_TIME: "Start time",
  WHO_PLAYED: "Who played",
  SHOW_NOTES: "Show notes",
  SONG_CREDITS: "Song credits",
  SOURCES: "Sources",
};

/** What changed on one show, short enough for one line: the change that says most, then how many other types there are. "New setlist", "New date and 3 more". */
export function updatesRowWords(kinds: readonly UpdateKind[]): string {
  const [first, ...others] = (Object.keys(UPDATE_ROW_WORDS) as UpdateKind[]).filter((kind) => kinds.includes(kind));
  if (!first) return "";
  return others.length === 0 ? UPDATE_ROW_WORDS[first] : `${UPDATE_ROW_WORDS[first]} and ${others.length} more`;
}

/** The labels of the two filters, and the contents filter's choice of every type. */
export const UPDATES_FILTER_WORDS = { contents: "Contents", range: "Period", all: "Everything" } as const;

/** A date range in words: "Last 7 days". */
export function updatesRangeWords(days: number): string {
  return `Last ${days} days`;
}

/** "1 show", "4 shows": the size of a listed type. */
export function updatesShowCount(count: number): string {
  return `${count} ${count === 1 ? "show" : "shows"}`;
}

/** "1 change", "12 changes": a counted type. A change to one show, or to one record on no show, counts once. */
export function updatesChangeCount(count: number): string {
  return `${count} ${count === 1 ? "change" : "changes"}`;
}

/** What a period with no change of each type had none of: the words read as a sentence after "No". */
const UPDATE_KIND_NONE_WORDS: Readonly<Record<UpdateKind, string>> = {
  NEW_DATE: "new dates",
  NEW_SETLIST: "new setlists",
  SETLIST_CORRECTION: "setlist corrections",
  DATE_VENUE_CORRECTION: "date or venue corrections",
  RECORDING_ADDED: "recordings added",
  START_TIME: "start time changes",
  WHO_PLAYED: "changes to who played",
  SHOW_NOTES: "show note changes",
  SONG_CREDITS: "song credit changes",
  SOURCES: "source changes",
};

/** A period with no changes: "No changes in the last 7 days.", or of one type: "No changes to who played in the last 30 days." */
export function updatesNoneWords(kind: UpdateKind | null, days: number): string {
  const what = kind === null ? "changes" : UPDATE_KIND_NONE_WORDS[kind];
  return `No ${what} in the last ${days} days.`;
}

/** The feed's entry title (data-model item 227): "Updates for December 27, 2026". `day` is yyyy-mm-dd. */
export function updatesFeedTitle(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const name = new Date(Date.UTC(year, month - 1, date)).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  return `Updates for ${name} ${date}, ${year}`;
}

/**
 * The words of a show in the feed, as the page's row has them: the date, a second show's time,
 * the place, then an unusual kind or status. The feed has no "?" marks, so a doubt is in words.
 */
export function updatesShowWords(row: Pick<ShowRow, "date" | "time" | "place" | "dateDoubt" | "placeDoubt" | "kind" | "status">): string {
  const date = dateWithTime(row.date ?? "Date not known", null);
  const doubt = (words: string | null | undefined) => (words ? ` (${words})` : "");
  const facts = [row.kind, row.status].filter(Boolean).map((words) => ` · ${words}`).join("");
  return `${date}${row.time ? ` (${row.time})` : ""}${doubt(row.dateDoubt)}, ${row.place || "Place not known"}${doubt(row.placeDoubt?.words)}${facts}`;
}
