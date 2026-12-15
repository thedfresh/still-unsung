import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { IndexGrid, type GridColumn } from "@/components/admin/index/index-grid";
import { JobCard, JobPage } from "@/components/admin/job-page";
import { RuleCheck } from "@/components/admin/changes/rule-check";
import { SAVE_RULES } from "@/lib/data/rules";

export const metadata = { title: "Save rules" };

/** The rules' columns (HSA-541): a save rule's number is its name ("save rule 9"), then what it says. */
const COLUMNS: readonly GridColumn[] = [
  { key: "rule", label: "Rule", width: "4.5rem", numeric: true },
  { key: "text", label: "What every save checks", width: "minmax(0px, 1fr)" },
];

/**
 * The Rules tab (HSA-438). The list names the rules: that needs no query. The check itself runs
 * only when the admin presses the button; this page never runs it on load.
 */
export default function SaveRulesPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <JobPage job="changes" active="rules" title="Changes" intro="The rules that every save enforces. Check the whole database against them when you ask.">
        <JobCard id="rule-check" title="Check the database">
          <RuleCheck />
        </JobCard>
        <IndexGrid
          label="Save rules"
          columns={COLUMNS}
          current={null}
          rows={SAVE_RULES.map((rule) => ({ id: rule.number, cells: { rule: rule.number, text: <span className="block truncate" title={rule.text}>{rule.text}</span> } }))}
        />
      </JobPage>
    </Suspense>
  );
}
