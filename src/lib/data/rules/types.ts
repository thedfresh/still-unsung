import type { Prisma } from "@/generated/prisma/client";

/**
 * The shapes of the save rules (architecture 3.2). This folder runs under plain Node too, for the
 * legacy import's report: no `@/` import at run time, only relative `.ts` paths.
 */

/** A transaction or the client: every rule reads through it. */
export type RuleDb = Prisma.TransactionClient;

/** One break of a rule, in plain words, naming the record. */
export interface Violation {
  rule: number;
  /** The record that breaks the rule: "Show 12". */
  record: string;
  message: string;
}

/**
 * Which records a rule looks at. "all" is the whole database (the report). A save gives the
 * records it wrote (`edited`) and those plus every record they point at (`related`), so a rule
 * about a show's sets runs when one of its sets changes.
 */
export type Scope = "all" | { edited: ReadonlyMap<string, readonly number[]>; related: ReadonlyMap<string, readonly number[]> };

/** The violations of one rule within a scope. */
export type Check = (db: RuleDb, scope: Scope) => Promise<Violation[]>;

export interface SaveRule {
  number: number;
  /** The rule in one plain sentence. */
  text: string;
  /** The record types whose change makes the save run the check. Empty: the report only. */
  reads: readonly string[];
  /** Checks the stored records. Missing when another part holds the rule (`heldBy`). */
  check?: Check;
  /** Where the rule is held when it is not a check on stored records, or held as well. */
  heldBy?: string;
}

/**
 * The IDs of one type in a scope: "all", or the edited (or related) records of that type. An
 * empty list means the save touched none.
 */
export function idsIn(scope: Scope, type: string, which: "edited" | "related" = "related"): number[] | "all" {
  if (scope === "all") return "all";
  return [...(scope[which].get(type) ?? [])];
}

/** A Prisma `where` on one field for a list of IDs; no filter for "all". */
export function whereIn(field: string, ids: number[] | "all"): Record<string, unknown> {
  return ids === "all" ? {} : { [field]: { in: ids } };
}

/** The keys that more than one row shares, each with its rows. */
export function duplicates<T>(rows: readonly T[], keyOf: (row: T) => string | null): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    if (key !== null) groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return new Map([...groups].filter(([, group]) => group.length > 1));
}

/** "1, 2 and 3". */
export function listWords(items: readonly (string | number)[]): string {
  const words = items.map(String);
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}
