import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell } from "@/components/admin/admin-shell";
import { SettingsList } from "@/components/admin/settings-list";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <AdminShell title="Settings" list={<SettingsList />}>
        <p>Choose a setting in the list.</p>
      </AdminShell>
    </Suspense>
  );
}
