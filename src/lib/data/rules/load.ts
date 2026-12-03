import { getPrisma } from "@/lib/db";
import { ruleReport, type RuleReportRow } from "./index";

/** The whole-database rule report, for the admin page. Read on each request: nothing is cached. */
export function loadRuleReport(): Promise<RuleReportRow[]> {
  return ruleReport(getPrisma());
}
