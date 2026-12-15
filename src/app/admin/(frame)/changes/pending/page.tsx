import Link from "next/link";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { IndexGrid, ROW_LINK_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { JobPage } from "@/components/admin/job-page";
import { listPendingPreviews } from "@/lib/data/changes/pending";

export const metadata = { title: "Open previews" };

const utc = (date: Date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

/** The open previews' columns (HSA-541): when the agent made it, what it does, who, and when it expires. */
const COLUMNS: readonly GridColumn[] = [
  { key: "made", label: "Made", width: "11rem" },
  { key: "what", label: "What it does", width: "minmax(0px, 1fr)" },
  { key: "by", label: "By", width: "minmax(0px, 14rem)" },
  { key: "expires", label: "Expires", width: "11rem" },
];

async function Previews() {
  // Sign-in first: nothing is read before this call.
  await requireAdminPage();
  const previews = await listPendingPreviews();
  return (
    <JobPage job="changes" active="previews" title="Changes" intro="Changes that an agent proposed and nobody applied yet, newest first. Open one to read it as cards, then apply it or discard it.">
      {previews.length === 0 ? (
        <p>No open previews.</p>
      ) : (
        <IndexGrid
          label="Open previews"
          columns={COLUMNS}
          current={null}
          rows={previews.map((preview) => ({
            id: preview.id,
            cells: {
              made: <span className="tabular-nums">{utc(preview.createdAt)}</span>,
              what: (
                <Link href={`/admin/changes/pending/${preview.id}`} className={`${ROW_LINK_CLASS} block truncate`} title={`${preview.counts} Evidence: ${preview.evidence}.`}>
                  {preview.counts}
                </Link>
              ),
              by: <span className="block truncate">{preview.userEmail ?? "unknown"}</span>,
              expires: <span className="tabular-nums">{utc(preview.expiresAt)}</span>,
            },
          }))}
        />
      )}
    </JobPage>
  );
}

export default function PendingPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <Previews />
    </Suspense>
  );
}
