// What the two node bundles share (the plain public server and the link check, HSA-657).
import path from "node:path";
import type { LogLevel, RollupLog } from "rolldown";

/** Drop React's "use client" notes; fail on a module that is not found. */
export function quietLog(level: LogLevel, log: RollupLog, handler: (level: LogLevel, log: RollupLog) => void): void {
  if (log.code === "MODULE_LEVEL_DIRECTIVE") return;
  if (log.code === "UNRESOLVED_IMPORT") throw new Error(log.message);
  handler(level, log);
}

/** True for a package (not a path, not an `@/` module): it loads from node_modules at run time. */
export function isPackage(id: string): boolean {
  return !id.startsWith(".") && !id.startsWith("@/") && !id.startsWith("\0") && !path.isAbsolute(id);
}
