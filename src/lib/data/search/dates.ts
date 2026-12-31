import { parseBound } from "@/lib/shows/period";
import type { DateBound } from "@/lib/shows/period";

/**
 * A date typed in a search box (`parseDate`): the forms readers type, read one
 * way. Pure: no database.
 *
 * - `1980`, `1980-02`, `1980-02-04` (ISO).
 * - `2/4/80`, `2/4/1980`, `2-4-1980`, `2.4.80` (month first, as a reader in the US types it).
 * - `Feb 4 1980`, `February 4, 1980`, `4 Feb 1980`, `Feb 4th, 1980`, `Feb 1980`.
 *
 * A year of two digits is 19xx from 30 up and 20xx below it: the archive runs from the 1960s.
 * An impossible date ("2/30/80") is not a date: it is searched as a name.
 */

const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** A month from its full name or its three-letter start ("sept" too), or null. */
function monthOf(word: string): number | null {
  const text = word.toLowerCase().replace(/\.$/, "");
  if (text.length < 3) return null;
  const at = MONTH_NAMES.findIndex((name) => name === text || (text.length <= name.length && name.startsWith(text) && (text.length === 3 || text === "sept")));
  return at < 0 ? null : at + 1;
}

function yearOf(text: string): number | null {
  if (!/^\d{2}$|^\d{4}$/.test(text)) return null;
  const year = Number(text);
  if (text.length === 4) return year;
  return year >= 30 ? 1900 + year : 2000 + year;
}

const two = (n: number) => String(n).padStart(2, "0");

/** Check the parts with the address rules (`parseBound`): real month, real day, a year the archive may hold. */
function bound(year: number, month: number | null, day: number | null): DateBound | null {
  const text = month === null ? String(year) : day === null ? `${year}-${two(month)}` : `${year}-${two(month)}-${two(day)}`;
  return parseBound(text);
}

/** A month and a day with no year. */
export interface DayOfYear {
  month: number;
  day: number;
}

/**
 * A day of any year typed with its month's name: "May 8", "8 May", "May 8th". Null for any other
 * text or an impossible day (February 29 is a day). The Dates picker reads it (HSA-672).
 */
export function parseDayOfYear(query: string): DayOfYear | null {
  const words = query.trim().replace(/,/g, "").replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/gi, "$1").split(/\s+/);
  if (words.length !== 2) return null;
  const month = words.map(monthOf).find((value) => value !== null) ?? null;
  const day = words.find((word) => /^\d{1,2}$/.test(word));
  if (month === null || day === undefined) return null;
  // 2000 is a leap year, so February 29 is a real day.
  return bound(2000, month, Number(day)) ? { month, day: Number(day) } : null;
}

/** The date in the text, or null when the text is not a date. */
export function parseDate(query: string): DateBound | null {
  const text = query.trim().replace(/\s+/g, " ");
  if (text === "") return null;

  const iso = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(text);
  if (iso) return bound(Number(iso[1]), iso[2] ? Number(iso[2]) : null, iso[3] ? Number(iso[3]) : null);

  const numbers = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(text);
  if (numbers) {
    const year = yearOf(numbers[3]);
    return year === null ? null : bound(year, Number(numbers[1]), Number(numbers[2]));
  }

  // Words: "Feb 4 1980", "February 4, 1980", "4 Feb 1980", "Feb 1980".
  const words = text.replace(/,/g, "").replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/gi, "$1").split(" ");
  const month = words.map(monthOf).find((value) => value !== null) ?? null;
  if (month === null) return null;
  const rest = words.filter((word) => monthOf(word) === null);
  if (rest.length === 1) {
    const year = /^\d{4}$/.test(rest[0]) ? Number(rest[0]) : null;
    return year === null ? null : bound(year, month, null);
  }
  if (rest.length === 2) {
    const year = rest.find((word) => /^\d{4}$/.test(word));
    const day = rest.find((word) => word !== year && /^\d{1,2}$/.test(word));
    return year && day ? bound(Number(year), month, Number(day)) : null;
  }
  return null;
}
