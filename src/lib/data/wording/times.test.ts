import { describe, expect, it } from "vitest";
import { clockText, dateWithTime, dateWords, timeLetter, timeParts, timeText } from "@/lib/data/wording";

/** A time as Prisma reads a `time` column: on 1970-01-01, and 24:00 as the start of the next day. */
const at = (hours: number, minutes = 0) => new Date(Date.UTC(1970, 0, 1, hours, minutes));

describe("timeText", () => {
  it("is the label alone, never a clock time", () => {
    const timed = { scheduledTime: at(20), scheduledTimeCertainty: "CONFIRMED" };
    expect(timeText({ ...timed, timeLabel: " Early " })).toBe("Early");
    expect(timeText({ ...timed, timeLabel: "afternoon" })).toBe("Afternoon");
    expect(timeText({ ...timed, timeLabel: null })).toBeNull();
    expect(timeText({ ...timed, timeLabel: " " })).toBeNull();
    // A show on 12/2 at 24:00 is a show of December 2: the date reads from the date parts alone.
    expect(dateWords(1979, 12, 2)).toBe("December 2, 1979");
  });

  it("gives the editor's box a 24-hour time, and 24:00 for midnight at the end of the date", () => {
    expect(clockText(at(9, 5))).toBe("09:05");
    expect(clockText(at(20, 30))).toBe("20:30");
    expect(clockText(at(0))).toBe("00:00");
    expect(clockText(at(24))).toBe("24:00");
  });
});

describe("timeParts", () => {
  const parts = (timeLabel: string | null, scheduledTime: Date | null, scheduledTimeCertainty = "CONFIRMED", date = "June 3, 1978") =>
    timeParts({ timeLabel, scheduledTime, scheduledTimeCertainty }, date);

  it("keeps the label and a confirmed time apart, and never says a time that is not confirmed", () => {
    expect(parts("Late", at(22))).toEqual({ label: "Late", clock: "10 pm" });
    expect(parts("Early", at(20), "POSSIBLE")).toEqual({ label: "Early", clock: null });
    expect(parts(null, at(20))).toEqual({ label: null, clock: "8 pm" });
    expect(parts(null, at(22, 30))).toEqual({ label: null, clock: "10:30 pm" });
    expect(parts(null, at(20), "PROBABLE")).toEqual({ label: null, clock: null });
  });

  it("drops a label that repeats the time or the date as written", () => {
    expect(parts("Midnight", at(24))).toEqual({ label: null, clock: "midnight" });
    expect(parts("Early", null, "CONFIRMED", "1978-07-22 (Early)")).toEqual({ label: null, clock: null });
  });
});

describe("timeLetter (HSA-535)", () => {
  it("marks an early and a late show with E and L, and no other label", () => {
    expect([" early ", "Late", "Midnight", null].map(timeLetter)).toEqual(["E", "L", null, null]);
  });
});

describe("dateWithTime (HSA-579)", () => {
  it("adds the time once, and not again when the date as written ends with it", () => {
    expect(dateWithTime("1978-07-22", "midnight")).toBe("1978-07-22 (midnight)");
    expect(dateWithTime("1978-07-22 (Midnight)", "midnight")).toBe("1978-07-22 (Midnight)");
    // A clock time never shows, not even one that the date as written ends with.
    expect(dateWithTime("1978-07-22 (10pm)", "Late")).toBe("1978-07-22 (Late)");
    expect(dateWithTime("1978-07-22 (8:30 p.m.)", null)).toBe("1978-07-22");
    expect(dateWithTime("1978-07-22", null)).toBe("1978-07-22");
  });
});
