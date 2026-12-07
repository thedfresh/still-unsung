import { Suspense } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { RecordLoading } from "@/components/admin/pane";

export const metadata = { title: "Drafts" };

export default function DraftsPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <AdminShell title="Drafts" paned>
        <p>A draft is the work that you did not save yet. The server keeps it, so you can go on from another device.</p>
        <p>Open a draft to go on in its editor. Discard a draft to clear it. A discard does not change the record.</p>
      </AdminShell>
    </Suspense>
  );
}
