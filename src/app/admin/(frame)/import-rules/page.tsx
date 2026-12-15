import { JobCard, jobPage } from "@/components/admin/job-page";
import { SettingsShell } from "@/components/admin/settings-shell";
import { ImportRulesPage } from "@/components/admin/import-rules-view";
import { getImportRulesForAdmin } from "@/lib/data/guide-pages";

export const metadata = { title: "Import rules" };

export default jobPage(async function Rules() {
  const rules = await getImportRulesForAdmin();
  return (
    <SettingsShell href="/admin/import-rules">
      <JobCard id="import-rules" title="Import rules">
        <ImportRulesPage rules={rules} />
      </JobCard>
    </SettingsShell>
  );
});
