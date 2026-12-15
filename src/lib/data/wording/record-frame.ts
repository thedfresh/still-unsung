/**
 * How the header of an admin record editor reads its facts (HSA-437): the pills under the name.
 * Pure: no database. The counts come from the counting module, never from the page.
 */

import { monthDayWords } from "./dates";
import { joinWords } from "./shows";

const showsText =(count: number) => `${count} ${count === 1 ? "show" : "shows"}`;

/** The private pill (HSA-455): it marks the exception. A public record has no pill; a record readers do not see has "Private". */
export const privatePillWords = (readersSee: boolean): string[] => (readersSee ? [] : ["Private"]);

/**
 * The name of a setlist row for a screen reader (HSA-455): the song, then the row and the set, as
 * the rest of the editor says them: "Test Song, row 3, set 2". A row with no title is "Row 3, set 2".
 */
export function segmentNameWords(number: string, workLabel: string | null, setNumber: number): string {
  return workLabel ? `${workLabel}, row ${number}, set ${setNumber}` : `Row ${number}, set ${setNumber}`;
}

/**
 * A setlist row inside a sentence (HSA-455), as the panels name it: `"Test Song" (set 2)`, or
 * `row 3 of set 2` when the row has no title. "row" stays lowercase.
 */
export function rowInSetWords(number: string, workLabel: string | null, setNumber: number): string {
  return workLabel ? `"${workLabel}" (set ${setNumber})` : `row ${number} of set ${setNumber}`;
}

/**
 * The kind line of a song's list card (HSA-535): "Song · by Robert Hunter". The names are the
 * whole work's credits, each once: the attributed ones, else the ones as credited. A traditional
 * work reads "Song · traditional"; a work with no credit reads its kind alone.
 */
export function workKindLine(kind: string | undefined, credits: ReadonlyArray<{ name: string; kind: string }>, traditional: boolean): string {
  // The kinds are stored in lower case ("song"): the line starts with a capital (HSA-541).
  const head = kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : "Work";
  if (traditional) return `${head} · traditional`;
  const attributed = credits.filter((credit) => credit.kind === "ATTRIBUTED");
  const names = [...new Set((attributed.length > 0 ? attributed : credits).map((credit) => credit.name).filter(Boolean))];
  return names.length > 0 ? `${head} · by ${joinWords(names)}` : head;
}

/** A work's pill: the shows that played it, by the song list's rule. */
export const playedAtWords = (count: number): string => `Played at ${showsText(count)}`;

/** A person's pill: the shows where the lineup rules put the person on stage. */
export const appearedAtWords = (count: number): string => `On stage at ${showsText(count)}`;

/** A place's pill: the shows at the place and inside it. */
export const shownHereWords = (count: number): string => `${showsText(count)} here`;

/** A band's pill: the shows billed under the band. */
export const billedAtWords = (count: number): string => `Billed at ${showsText(count)}`;

const countWords = (count: number, one: string, many: string): string | null => (count === 0 ? null : `${count} ${count === 1 ? one : many}`);

/** The whole number of a typed date part, or null when it is empty or not a number. */
const partOf = (text: string): number | null => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

/**
 * What a closed band-member line says about the fields behind its ⋯ (HSA-449): the month and day,
 * the end's month and day, how sure the date is when it is not confirmed, and the counts of
 * instruments and citations. An empty string when nothing is behind the ⋯.
 */
export function memberSummaryWords(row: { month: string; day: string; endMonth: string; endDay: string; instruments: number; citations: number }): string {
  const start = monthDayWords(partOf(row.month), partOf(row.day));
  const end = monthDayWords(partOf(row.endMonth), partOf(row.endDay));
  return [start && end ? `${start} to ${end}` : start ? start : end ? `to ${end}` : null, countWords(row.instruments, "instrument", "instruments"), countWords(row.citations, "citation", "citations")]
    .filter(Boolean)
    .join(" · ");
}

/** What a closed place-name line says about its notes and citations. An empty string for none. */
export function nameSummaryWords(row: { notes: number; citations: number }): string {
  return [countWords(row.notes, "note", "notes"), countWords(row.citations, "citation", "citations")].filter(Boolean).join(" · ");
}
