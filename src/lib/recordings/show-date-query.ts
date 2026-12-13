/**
 * The text a recording search reads (HSA-454): the date of a show, as `1978`, `1978-05` or
 * `1978-05-23`. Pure: no database, no React.
 */

export interface RecordingChoice {
  id: number;
  label: string;
}

export interface ShowDateQuery {
  year: number;
  month?: number;
  day?: number;
}

/** The date in the typed text, or null when the text is not a year, a month or a day. */
export function showDateQuery(text: string): ShowDateQuery | null {
  const match = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(text.trim());
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), match[2] ? Number(match[2]) : undefined, match[3] ? Number(match[3]) : undefined];
  if ((month !== undefined && (month < 1 || month > 12)) || (day !== undefined && (day < 1 || day > 31))) return null;
  return { year, ...(month === undefined ? {} : { month }), ...(day === undefined ? {} : { day }) };
}
