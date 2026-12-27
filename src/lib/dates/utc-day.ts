import { AppError } from "@/lib/errors";

/**
 * A range of whole days in UTC, from two dates written `2026-12-21`: the first moment of `from`
 * and the last moment of `to`. The change log reads its times in UTC (`utcMinute`), so its ranges
 * do too. A date that is not on the calendar, or a `from` after `to`, is refused. Pure.
 */
export function utcDayRange(from?: string, to?: string): { from?: Date; to?: Date } {
  const start = from === undefined ? undefined : utcDay(from, "from", "T00:00:00.000Z");
  const end = to === undefined ? undefined : utcDay(to, "to", "T23:59:59.999Z");
  if (start && end && start > end) throw new AppError("invalid_input", `"from" (${from}) is after "to" (${to}).`);
  return { from: start, to: end };
}

function utcDay(day: string, name: string, time: string): Date {
  const at = new Date(`${day}${time}`);
  // `2026-02-31` parses to no date, or to a date in March: neither is the day that was asked.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== day) {
    throw new AppError("invalid_input", `"${name}" must be a date as YYYY-MM-DD: ${day}.`);
  }
  return at;
}
