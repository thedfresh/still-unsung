/** The fields of a show that its time reads from (data-model item 95, as amended). */
export interface ShowTime {
  timeLabel: string | null;
  /** The time on 1970-01-01; 24:00 reads back as the start of 1970-01-02. */
  scheduledTime: Date | null;
  scheduledTimeCertainty: string;
}

const MINUTES_IN_DAY = 1440;

/** A clock time in words: "8 PM", "10:30 PM", "midnight" for 24:00 (the end of the show's own date). */
function clockWords(time: Date): string {
  const minutes = Math.round(time.getTime() / 60000);
  if (minutes === MINUTES_IN_DAY) return "midnight";
  const hour = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}${minute === 0 ? "" : `:${String(minute).padStart(2, "0")}`} ${hour < 12 ? "AM" : "PM"}`;
}

/** A stored time as the show editor's box shows it: "20:30", and "24:00" for midnight at the end of the date. */
export function clockText(time: Date): string {
  const minutes = Math.round(time.getTime() / 60000);
  if (minutes === MINUTES_IN_DAY) return "24:00";
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

/**
 * A stored `@db.Time` value as `clockText` words it. The value is a Date, or the ISO string that a
 * stored change keeps (`1970-01-01T20:00:00.000Z`). Null when it is not a time.
 */
export function storedTimeText(value: unknown): string | null {
  const time = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  return time === null || Number.isNaN(time.getTime()) ? null : clockText(time);
}

/** A time's words without case, spaces or dots: "10 PM" and "10pm" are the same time. */
const sameTimeWords = (text: string): string => text.toLowerCase().replace(/[\s.]/g, "");

/**
 * A date text with the show's time qualifier after it: "June 15, 1976 (Early)". The bare date when
 * there is no qualifier, or when the date as written already ends with it: an imported
 * "1978-07-22 (Midnight)" never reads "(Midnight) (midnight)" (HSA-579).
 */
export function dateWithTime(date: string, time: string | null | undefined): string {
  if (!time) return date;
  const written = /\(([^()]*)\)\s*$/.exec(date)?.[1];
  return written !== undefined && sameTimeWords(written) === sameTimeWords(time) ? date : `${date} (${time})`;
}

/** The letter of an early or late show (HSA-535): "E", "L"; null for any other label or none. Case and edge spaces do not count. */
export function timeLetter(label: string | null): "E" | "L" | null {
  const word = (label ?? "").trim().toLowerCase();
  return word === "early" ? "E" : word === "late" ? "L" : null;
}

/**
 * The two parts of a show's time, for its own page: the label, which goes beside the date
 * ("Early"), and the confirmed clock time, which gets a line of its own ("8 PM"). A label that only
 * repeats the clock time ("Midnight" at 24:00), or that the date as written already ends with, is
 * dropped, so nothing reads twice.
 */
export function timeParts(show: ShowTime, date: string): { label: string | null; clock: string | null } {
  const clock = show.scheduledTime !== null && show.scheduledTimeCertainty === "CONFIRMED" ? clockWords(show.scheduledTime) : null;
  const label = show.timeLabel?.trim() || null;
  const repeats = label !== null && ((clock !== null && sameTimeWords(label) === sameTimeWords(clock)) || dateWithTime(date, label) === date);
  return { label: repeats ? null : label, clock };
}

/**
 * The time of a show as a page prints it (item 95): the time only when it is confirmed, else the
 * label as the source states it ("Early"), else nothing. A label's default time is "possible", so
 * it never shows: it only sorts the show.
 */
export function timeText(show: ShowTime): string | null {
  if (show.scheduledTime !== null && show.scheduledTimeCertainty === "CONFIRMED") return clockWords(show.scheduledTime);
  const label = show.timeLabel?.trim();
  return label ? label : null;
}
