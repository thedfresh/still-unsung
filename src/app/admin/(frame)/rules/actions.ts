"use server";

import { z } from "zod";
import { defineAction } from "@/lib/actions";
import { loadRuleReport } from "@/lib/data/rules/load";

/** The breaks shown for one rule; the rest are counted. */
const SHOWN = 50;

/** One rule of the report, as the page draws it. A rule with no check on stored records has `breaks` null. */
export interface RuleLine {
  number: number;
  text: string;
  heldBy: string | null;
  breaks: { messages: string[]; more: number } | null;
  /** How many records break the rule. */
  count: number;
}

export interface RuleCheckState {
  /** Null until the admin presses the button. */
  lines: RuleLine[] | null;
  error: string | null;
  checkedAt: string | null;
}

const run = defineAction({
  input: z.object({}),
  roles: ["ADMIN"],
  run: async (): Promise<RuleLine[]> => {
    const rows = await loadRuleReport();
    return rows.map((row) => ({
      number: row.number,
      text: row.text,
      heldBy: row.heldBy,
      count: row.breaks?.length ?? 0,
      breaks: row.breaks ? { messages: row.breaks.slice(0, SHOWN).map((broken) => broken.message), more: Math.max(0, row.breaks.length - SHOWN) } : null,
    }));
  },
});

/**
 * Run the save-rule check over the whole database (HSA-438). It runs only when the admin presses
 * "Check the rules now": no page load runs it, and nothing keeps its answer.
 */
export async function checkRulesAction(_previous: RuleCheckState, formData: FormData): Promise<RuleCheckState> {
  const result = await run(formData);
  if (!result.ok) return { lines: null, error: result.error.message, checkedAt: null };
  return { lines: result.data, error: null, checkedAt: new Date().toISOString().slice(0, 16).replace("T", " ") };
}
