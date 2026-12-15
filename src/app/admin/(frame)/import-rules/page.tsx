import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { JobCard } from "@/components/admin/job-page";
import { SettingsShell } from "@/components/admin/settings-shell";
import { ImportRulesPage } from "@/components/admin/import-rules-view";
import { getImportRulesForAdmin } from "@/lib/data/guide-pages";

export const metadata = { title: "Import rules" };

async function Rules() {
  // Sign-in first: nothing is read before this call.
  await requireAdminPage();
  const rules = await getImportRulesForAdmin();
  return (
    <SettingsShell href="/admin/import-rules">
      <JobCard id="import-rules" title="Import rules">
        <ImportRulesPage rules={rules} />
      </JobCard>
    </SettingsShell>
  );
}

export default function ImportRulesRoute() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <Rules />
    </Suspense>
  );
}
