import { isCalendarDay } from "@/lib/dates/validity";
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
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!parts || !isCalendarDay(Number(parts[1]), Number(parts[2]), Number(parts[3]))) {
    throw new AppError("invalid_input", `"${name}" must be a date as YYYY-MM-DD: ${day}.`);
  }
  return new Date(`${day}${time}`);
}
