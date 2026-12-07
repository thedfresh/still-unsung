import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell } from "@/components/admin/admin-shell";

export const metadata = { title: "Lists" };

export default function ListsPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <AdminShell title="Lists" paned>
        <p>Pick a list to add, rename, reorder or remove its values. Each change saves at once.</p>
      </AdminShell>
    </Suspense>
  );
}
