/**
 * The short line beside a show on the updates page (data-model item 220): the site makes it from
 * the stored change; nobody writes it. Setlist corrections name the song and what happened to it,
 * or give a count. Date and venue corrections give the old and the new value. A recording names
 * the recording. Pure: no database.
 */
import { publicDate, type DateParts } from "./dates";
import { recordingName, capitalize } from "./review";

/** What happened to one song of a setlist. */
export type SongChange =
  | { action: "added"; title: string; set: string }
  | { action: "removed"; title: string; set: string }
  | { action: "replaced"; title: string; oldTitle: string; set: string }
  | { action: "moved"; title: string; set: string }
  | { action: "reordered"; title: string; set: string }
  | { action: "segue"; title: string; set: string }
  | { action: "corrected"; title: string; set: string };

/** The title of a song with no known work. */
export const UNKNOWN_SONG = "an unknown song";

const quoted = (title: string): string => (title === UNKNOWN_SONG ? title : `“${title}”`);
/** " to Second set", or nothing for a show's one plain set. */
const toSet = (set: string): string => (set ? ` to ${set}` : "");
const inSet = (set: string): string => (set ? ` in ${set}` : "");
const fromSet = (set: string): string => (set ? ` from ${set}` : "");

function songLine(change: SongChange): string {
  const title = quoted(change.title);
  switch (change.action) {
    case "added":
      return `Added ${title}${toSet(change.set)}`;
    case "removed":
      return `Removed ${title}${fromSet(change.set)}`;
    case "replaced":
      return `Changed ${quoted(change.oldTitle)} to ${title}${inSet(change.set)}`;
    case "moved":
      return `Moved ${title}${toSet(change.set)}`;
    case "reordered":
      return `Moved ${title}${inSet(change.set)}`;
    case "segue":
      return `Changed the segue after ${title}`;
    case "corrected":
      return `Corrected ${title}${inSet(change.set)}`;
  }
}

/**
 * The line of a setlist correction: one song by name ("Added “Doin' That Rag” to Second set"),
 * or a count for a larger rework ("9 songs changed"). A change whose names are not known any more
 * (null) is counted.
 */
export function setlistCorrectionLine(changes: ReadonlyArray<SongChange | null>): string {
  if (changes.length === 1 && changes[0]) return songLine(changes[0]);
  return changes.length === 1 ? "1 song changed" : `${changes.length} songs changed`;
}

/** The parts of a show that a date and venue correction reads. */
export interface DateVenueParts {
  date: DateParts;
  /** The venue's name; null for no venue. */
  place: string | null;
  status: string;
}

/** True when the date reads differently: a change of certainty alone counts, as the page shows it. */
export function dateMoved(before: DateParts, after: DateParts): boolean {
  return publicDate(before).text !== publicDate(after).text;
}

/** The status words of a canceled show; null when the change neither cancels nor restores the show. */
export function canceledWords(before: string, after: string): string | null {
  if (after === before) return null;
  if (after === "CANCELED") return "Show canceled";
  if (before === "CANCELED") return "No longer canceled";
  return null;
}

/**
 * The line of a date and venue correction, from the parts that changed: "Date moved from May 6,
 * 1979 to May 7, 1979; Venue changed from A to B". `placeChanged` says the venue changed.
 */
export function dateVenueLine(before: DateVenueParts, after: DateVenueParts, placeChanged: boolean): string | null {
  const parts: string[] = [];
  if (dateMoved(before.date, after.date)) parts.push(`Date moved from ${publicDate(before.date).text} to ${publicDate(after.date).text}`);
  if (placeChanged) {
    if (before.place && after.place) parts.push(`Venue changed from ${before.place} to ${after.place}`);
    else if (after.place) parts.push(`Venue added: ${after.place}`);
    else parts.push("Venue removed");
  }
  const status = canceledWords(before.status, after.status);
  if (status) parts.push(status);
  return parts.length > 0 ? parts.join("; ") : null;
}

/** The line of recordings added to one show: one by its type ("AUD recording"), more as a count ("2 recordings"). */
export function recordingsLine(types: ReadonlyArray<string | null>): string {
  return types.length === 1 ? capitalize(recordingName(types[0])) : `${types.length} recordings`;
}
