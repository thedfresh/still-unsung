import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell } from "@/components/admin/admin-shell";
import { ChangesList } from "@/components/admin/changes/changes-list";
import { RuleCheck } from "@/components/admin/changes/rule-check";
import { SAVE_RULES } from "@/lib/data/rules";

export const metadata = { title: "Save rules" };

/**
 * The Rules tab (HSA-438). The list names the rules: that needs no query. The check itself runs
 * only when the admin presses the button; this page never runs it on load.
 */
export default function SaveRulesPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <AdminShell
        title="Save rules"
        list={
          <ChangesList
            active="rules"
            intro="The rules that every save enforces."
            empty="No rules."
            rows={SAVE_RULES.map((rule) => ({ id: String(rule.number), href: `/admin/rules#rule-${rule.number}`, title: `Rule ${rule.number}`, meta: rule.text, current: false }))}
          />
        }
      >
        <RuleCheck />
      </AdminShell>
    </Suspense>
  );
}
