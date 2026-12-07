import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell } from "@/components/admin/admin-shell";
import { JobLinks } from "@/components/admin/job-links";
import { ADMIN_NAV } from "@/lib/admin-nav";

export const metadata = { title: "Catalogue" };

// Until the catalogue has its own list pane, this page links every record type, the lists and the
// sources, and the open previews.
export default function CataloguePage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <AdminShell title="Catalogue">
        <JobLinks job="catalogue" extra={ADMIN_NAV.filter((item) => item.href === "/admin/changes/pending")} />
      </AdminShell>
    </Suspense>
  );
}
