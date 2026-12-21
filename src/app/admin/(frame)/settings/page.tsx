import { AdminLink } from "@/components/admin/ui/admin-link";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { IndexGrid, ROW_LINK_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { JobPage } from "@/components/admin/job-page";
import { ADMIN_NAV } from "@/lib/admin-nav";

export const metadata = { title: "Settings" };

const COLUMNS: readonly GridColumn[] = [
  { key: "page", label: "Setting", width: "12rem" },
  { key: "purpose", label: "What it is for", width: "minmax(0px, 1fr)" },
];

/** Settings (HSA-541): each page of the Settings job on the index grid, with what it is for. */
export default function SettingsPage() {
  const pages = ADMIN_NAV.filter((item) => item.job === "settings");
  return (
    <Suspense fallback={<RecordLoading />}>
      <JobPage job="settings" active={null} title="Settings">
        <IndexGrid
          label="Settings"
          columns={COLUMNS}
          current={null}
          // A setting has no number of its own: its place in the list is its row's id.
          rows={pages.map((item, at) => ({
            id: at,
            cells: {
              page: (
                <AdminLink href={item.href} className={ROW_LINK_CLASS}>
                  {item.label}
                </AdminLink>
              ),
              purpose: <span className="block truncate">{item.purpose}</span>,
            },
          }))}
        />
      </JobPage>
    </Suspense>
  );
}
