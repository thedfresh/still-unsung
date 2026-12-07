import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell } from "@/components/admin/admin-shell";

export const metadata = { title: "Open previews" };

export default function PendingPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <AdminShell title="Open previews" paned>
        <p>Pick a preview in the list to read it as cards. Then apply it or discard it.</p>
      </AdminShell>
    </Suspense>
  );
}
