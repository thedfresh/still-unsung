import { describe, expect, it } from "vitest";
import {
  assignShowTiming,
  isSeasonDate,
  splitMarkedCredit,
  splitTimeOfDay,
} from "./rules.ts";

describe("splitMarkedCredit (review list 08)", () => {
  it("credits a name marked with ? as possible", () => {
    expect(splitMarkedCredit("Test Author?, Other Writer")).toEqual([{ name: "Test Author", possible: true }, { name: "Other Writer", possible: false }]);
    expect(splitMarkedCredit("Test Author(?)")).toEqual([{ name: "Test Author", possible: true }]);
    expect(splitMarkedCredit("Test Author")).toEqual([{ name: "Test Author", possible: false }]);
    expect(splitMarkedCredit("Traditional?")).toBeNull();
  });
});

describe("audit decisions (items 118 to 121)", () => {

  it("reads season dates and a time of day in the written date", () => {
    expect(isSeasonDate("Summer 1976")).toBe(true);
    expect(isSeasonDate("June 1976")).toBe(false);
    expect(splitTimeOfDay("June 5, 1977 (Afternoon)")).toEqual({ display: "June 5, 1977", label: "Afternoon" });
    expect(splitTimeOfDay("June 5, 1977")).toEqual({ display: "June 5, 1977", label: null });
    expect(splitTimeOfDay(null)).toEqual({ display: null, label: null });
  });
});

describe("assignShowTiming (item 95, amended)", () => {
  type Spec = { id: number; date: [number, number, number]; timing?: string; label?: string; act?: boolean; old?: number };
  const input = ({ id, date: [year, month, day], timing, label, act, old }: Spec) => ({
    id, year, month, day, timing: timing ?? null, label: label ?? null, hunterBand: !act, oldOrder: old ?? null,
  });

  it("gives a label its default time as possible, a clock time as confirmed, and orders only the shows that tie on time", () => {
    const result = assignShowTiming([
      // An afternoon show from the written date, an early and a late show: the times sort them.
      input({ id: 1, date: [1979, 4, 7], label: "Afternoon" }),
      input({ id: 2, date: [1979, 4, 7], timing: "Late" }),
      input({ id: 3, date: [1979, 4, 7], timing: "Early" }),
      // Two late shows tie: Hunter's own show before the act he opened for, whatever the old order.
      input({ id: 4, date: [1980, 2, 28], timing: "Late", act: true, old: 1 }),
      input({ id: 5, date: [1980, 2, 28], timing: "Late", old: 2 }),
      input({ id: 6, date: [1980, 2, 28], timing: "Early" }),
      // Two shows with no time, both Hunter's: the old site's order.
      input({ id: 7, date: [1981, 1, 1], old: 9 }),
      input({ id: 8, date: [1981, 1, 1], old: 3 }),
      // Clock times from the source; midnight is the end of the date.
      input({ id: 9, date: [1978, 7, 22], timing: "Midnight" }),
      input({ id: 10, date: [1978, 7, 22], timing: "8 PM" }),
      input({ id: 11, date: [1978, 7, 22], timing: "10pm" }),
    ]);
    const time = (id: number) => {
      const slot = result.get(id);
      return [slot?.timeLabel, slot?.scheduledTime, slot?.scheduledTimeCertainty, slot?.orderOnDate, slot?.orderedOn];
    };
    expect(time(1)).toEqual(["Afternoon", "14:00:00", "POSSIBLE", null, null]);
    expect(time(3)).toEqual(["Early", "20:00:00", "POSSIBLE", null, null]);
    expect(time(2)).toEqual(["Late", "22:00:00", "POSSIBLE", null, null]);
    expect(time(6)).toEqual(["Early", "20:00:00", "POSSIBLE", null, null]);
    expect(time(5)).toEqual(["Late", "22:00:00", "POSSIBLE", 2, "1980-02-28"]);
    expect(time(4)).toEqual(["Late", "22:00:00", "POSSIBLE", 3, "1980-02-28"]);
    expect(time(8)).toEqual([null, null, "CONFIRMED", 1, "1981-01-01"]);
    expect(time(7)).toEqual([null, null, "CONFIRMED", 2, "1981-01-01"]);
    expect(time(10)).toEqual([null, "20:00:00", "CONFIRMED", null, null]);
    expect(time(11)).toEqual([null, "22:00:00", "CONFIRMED", null, null]);
    expect(time(9)).toEqual(["Midnight", "24:00:00", "CONFIRMED", null, null]);
  });

  it("reads a bare Midnight with no clock time on its date as the label's default time, possible", () => {
    const result = assignShowTiming([input({ id: 1, date: [1982, 3, 5], timing: "Midnight" }), input({ id: 2, date: [1982, 3, 5], timing: "Early" })]);
    expect(result.get(1)).toMatchObject({ timeLabel: "Midnight", scheduledTime: "24:00:00", scheduledTimeCertainty: "POSSIBLE" });
  });
});
