import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  KNOWN_TOP_LEVEL_PATHS,
  highKey,
  lowKey,
  parseBound,
  parsePeriod,
  periodPath,
  periodWords,
  stepPeriod,
} from "./period";

describe("parseBound", () => {
  it("reads a year, a month and a date", () => {
    expect(parseBound("1978")).toEqual({ year: 1978, month: null, day: null });
    expect(parseBound("1978-05")).toEqual({ year: 1978, month: 5, day: null });
    expect(parseBound("1978-05-13")).toEqual({ year: 1978, month: 5, day: 13 });
  });

  it("refuses an impossible date or other text", () => {
    for (const text of ["1978-13", "1978-00", "1978-02-30", "1979-02-29", "78", "1978-5", "abcd", "", "0999"]) {
      expect(parseBound(text), text).toBeNull();
    }
    expect(parseBound("1980-02-29")).not.toBeNull();
  });
});

describe("parsePeriod", () => {
  it("reads one bound or a range", () => {
    expect(parsePeriod("1978")).toEqual({ from: { year: 1978, month: null, day: null }, to: { year: 1978, month: null, day: null } });
    expect(parsePeriod("1978-05--1978-08")?.to).toEqual({ year: 1978, month: 8, day: null });
  });

  it("refuses a range that ends before it starts, or three parts", () => {
    expect(parsePeriod("1980--1978")).toBeNull();
    expect(parsePeriod("1978--1979--1980")).toBeNull();
    expect(parsePeriod("1978--")).toBeNull();
  });

  it("a range may start and end in the same year", () => {
    expect(parsePeriod("1978-05--1978")).not.toBeNull();
  });

  it("keys cover the whole bound", () => {
    const year = parseBound("1978");
    expect(year && lowKey(year)).toBe(19780000);
    expect(year && highKey(year)).toBe(19789999);
  });
});

describe("words and addresses", () => {
  it("says the period in words", () => {
    const words = (text: string) => {
      const period = parsePeriod(text);
      return period ? periodWords(period) : null;
    };
    expect(words("1978")).toBe("1978");
    expect(words("1978-05")).toBe("May 1978");
    expect(words("1978-05-13")).toBe("May 13, 1978");
    expect(words("1978--1980")).toBe("1978 to 1980");
  });

  it("gives the address of a period, and a range of one bound is the bound", () => {
    const one = parsePeriod("1978--1978");
    expect(one && periodPath(one)).toBe("/1978");
    const range = parsePeriod("1978-05--1979");
    expect(range && periodPath(range)).toBe("/1978-05--1979");
  });

  it("steps a year, a month and a date, across the year end", () => {
    const step = (text: string, by: 1 | -1) => {
      const period = parsePeriod(text);
      const next = period && stepPeriod(period, by);
      return next ? periodPath(next) : null;
    };
    expect(step("1978", 1)).toBe("/1979");
    expect(step("1978-12", 1)).toBe("/1979-01");
    expect(step("1978-01", -1)).toBe("/1977-12");
    expect(step("1978-12-31", 1)).toBe("/1979-01-01");
    expect(step("1978--1980", 1)).toBeNull();
  });
});

describe("the clash check (D1)", () => {
  /** The first part of every path the app serves, found from the folders and files in `src/app`. */
  function appTopLevel(): string[] {
    const root = path.join(process.cwd(), "src", "app");
    const out: string[] = [];
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith("(")) {
        for (const inner of readdirSync(path.join(root, entry.name), { withFileTypes: true })) if (inner.isDirectory()) out.push(inner.name);
      } else {
        out.push(entry.name.replace(/\.(ts|tsx)$/, ""));
      }
    }
    return out;
  }

  it("no old or new top-level path reads as a period, or starts with four digits", () => {
    const names = [...KNOWN_TOP_LEVEL_PATHS, ...appTopLevel()];
    expect(names).toContain("shows");
    expect(names).toContain("years");
    for (const name of names) {
      expect(parsePeriod(name), name).toBeNull();
      // The proxy sends every path that starts with four digits to the period pages.
      expect(/^\d{4}/.test(name), name).toBe(false);
    }
  });
});
