import { describe, expect, it } from "vitest";
import { postgresMs, processTimes, treeMs, type ProcessTime } from "./cpu.ts";

const ALL: ProcessTime[] = [
  { pid: 1, ppid: 0, name: "init", ms: 1000 },
  { pid: 10, ppid: 1, name: "node", ms: 50 },
  { pid: 11, ppid: 10, name: "node", ms: 20 },
  { pid: 12, ppid: 11, name: "node", ms: 5 },
  { pid: 20, ppid: 1, name: "postgres", ms: 30 },
  { pid: 21, ppid: 20, name: "postgres", ms: 7 },
];

describe("processor time for measure:public", () => {
  it("adds a process and every process under it", () => {
    expect(treeMs(ALL, 10)).toBe(75);
    expect(treeMs(ALL, 12)).toBe(5);
    expect(treeMs(ALL, 99)).toBeNull();
  });

  it("adds every Postgres process, or gives null when none is visible", () => {
    expect(postgresMs(ALL)).toBe(37);
    expect(postgresMs(ALL.filter((one) => one.name !== "postgres"))).toBeNull();
  });

  it.runIf(process.platform === "linux" || process.platform === "darwin")("reads this test's own process", () => {
    expect(treeMs(processTimes(), process.pid)).toBeGreaterThanOrEqual(0);
  });
});
