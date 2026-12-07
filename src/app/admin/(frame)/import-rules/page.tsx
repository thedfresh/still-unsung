import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { SettingsList } from "@/components/admin/settings-list";
import { ImportRulesPage } from "@/components/admin/import-rules-view";
import { getImportRulesForAdmin } from "@/lib/data/guide-pages";

export const metadata = { title: "Import rules" };

async function Rules() {
  // Sign-in first: nothing is read before this call.
  await requireAdminPage();
  const rules = await getImportRulesForAdmin();
  return (
    <AdminShell title="Import rules" list={<SettingsList />}>
      <ImportRulesPage rules={rules} />
    </AdminShell>
  );
}

export default function ImportRulesRoute() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <Rules />
    </Suspense>
  );
}
