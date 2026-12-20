// Processor time of the processes on this machine, for `npm run measure:public` (HSA-603).
// Linux reads /proc (10 ms steps); macOS reads `ps` (10 ms steps). Other systems give nothing.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

/** One process: its id, its parent, its name and its processor time so far, in milliseconds. */
export interface ProcessTime {
  pid: number;
  ppid: number;
  name: string;
  ms: number;
}

/** Linux: user plus system time from /proc/<pid>/stat, in clock ticks of 10 ms. */
function linuxProcesses(): ProcessTime[] {
  const found: ProcessTime[] = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, "utf8");
      // The name is in parentheses and may hold spaces; the fields after it are plain.
      const close = stat.lastIndexOf(")");
      const name = stat.slice(stat.indexOf("(") + 1, close);
      const fields = stat.slice(close + 2).split(" ");
      // After the name: state (0), ppid (1), ..., utime (11), stime (12).
      found.push({ pid: Number(entry), ppid: Number(fields[1]), name, ms: (Number(fields[11]) + Number(fields[12])) * 10 });
    } catch {
      // The process ended while we read.
    }
  }
  return found;
}

/** "1:02.34" (minutes, seconds) or "1:02:03.45" (hours too), as macOS `ps` writes cputime. */
function clockMs(text: string): number {
  return text.split(":").reduce((sum, part) => sum * 60 + Number(part), 0) * 1000;
}

/** macOS: every process from `ps`. */
function psProcesses(): ProcessTime[] {
  const out = execFileSync("ps", ["-A", "-o", "pid=,ppid=,cputime=,comm="], { encoding: "utf8" });
  return out
    .split("\n")
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map(([, pid, ppid, time, comm]) => ({ pid: Number(pid), ppid: Number(ppid), name: comm.split("/").at(-1) ?? comm, ms: clockMs(time) }));
}

/** Every process this user can see, or an empty list on a system this does not read. */
export function processTimes(): ProcessTime[] {
  if (process.platform === "linux") return linuxProcesses();
  if (process.platform === "darwin") return psProcesses();
  return [];
}

/** The processor time of a process and every process under it. Null when the process is gone. */
export function treeMs(all: readonly ProcessTime[], root: number): number | null {
  if (!all.some((one) => one.pid === root)) return null;
  const tree = new Set([root]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const one of all) if (!tree.has(one.pid) && tree.has(one.ppid)) grew = tree.add(one.pid).size > 0;
  }
  return all.filter((one) => tree.has(one.pid)).reduce((sum, one) => sum + one.ms, 0);
}

/**
 * The processor time of every Postgres process on this machine: the server and its backends.
 * Null when none is visible (a database in a container or on another machine).
 */
export function postgresMs(all: readonly ProcessTime[]): number | null {
  const mine = all.filter((one) => one.name === "postgres" || one.name.startsWith("postgres:"));
  return mine.length === 0 ? null : mine.reduce((sum, one) => sum + one.ms, 0);
}
