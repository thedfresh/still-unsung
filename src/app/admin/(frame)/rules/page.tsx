import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { SettingsList } from "@/components/admin/settings-list";
import { loadRuleReport } from "@/lib/data/rules/load";

export const metadata = { title: "Save rules" };

/** The breaks shown for one rule; the rest are counted. */
const SHOWN = 50;

async function RuleReport() {
  // Sign-in first: nothing is read before this call.
  await requireAdminPage();
  const rows = await loadRuleReport();
  return (
    <AdminShell title="Save rules" list={<SettingsList />}>
      <p>Every rule that a save enforces, run over the whole database, with the records that break it. Except for rules 2 and 8, which only this report checks, a save that touches a listed record is refused until the break is fixed.</p>
      <ol className="flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.number}>
            <p>
              <strong>Rule {row.number}.</strong> {row.text}{" "}
              {row.breaks === null ? null : <strong>{row.breaks.length === 0 ? "No breaks." : `${row.breaks.length} breaks.`}</strong>}
            </p>
            {row.heldBy ? <p>Held by {row.heldBy}.</p> : null}
            {row.breaks && row.breaks.length > 0 ? (
              <ul className="list-disc pl-6">
                {row.breaks.slice(0, SHOWN).map((broken, index) => (
                  <li key={`${broken.record}-${index}`}>{broken.message}</li>
                ))}
                {row.breaks.length > SHOWN ? <li>… and {row.breaks.length - SHOWN} more.</li> : null}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
    </AdminShell>
  );
}

export default function SaveRulesPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <RuleReport />
    </Suspense>
  );
}
