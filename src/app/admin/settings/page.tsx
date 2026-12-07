import { Suspense } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { JobLinks } from "@/components/admin/job-links";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <AdminShell title="Settings">
        <JobLinks job="settings" />
      </AdminShell>
    </Suspense>
  );
}
