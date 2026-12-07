import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell } from "@/components/admin/admin-shell";
import { JobLinks } from "@/components/admin/job-links";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <AdminShell title="Settings">
        <JobLinks job="settings" />
      </AdminShell>
    </Suspense>
  );
}
