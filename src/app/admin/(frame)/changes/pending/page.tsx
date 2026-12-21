import { AdminLink } from "@/components/admin/ui/admin-link";
import { IndexGrid, ROW_LINK_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { JobPage, jobPage } from "@/components/admin/job-page";
import { listPendingPreviews } from "@/lib/data/changes/pending";
import { utcMinute as utc } from "@/lib/dates/utc-minute";

export const metadata = { title: "Open previews" };

/** The open previews' columns (HSA-541): when the agent made it, what it does, who, and when it expires. */
const COLUMNS: readonly GridColumn[] = [
  { key: "made", label: "Made", width: "11rem" },
  { key: "what", label: "What it does", width: "minmax(0px, 1fr)" },
  { key: "by", label: "By", width: "minmax(0px, 14rem)" },
  { key: "expires", label: "Expires", width: "11rem" },
];

export default jobPage(async function Previews() {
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
                <AdminLink href={`/admin/changes/pending/${preview.id}`} className={`${ROW_LINK_CLASS} block truncate`} title={`${preview.counts} Evidence: ${preview.evidence}.`}>
                  {preview.counts}
                </AdminLink>
              ),
              by: <span className="block truncate">{preview.userEmail ?? "unknown"}</span>,
              expires: <span className="tabular-nums">{utc(preview.expiresAt)}</span>,
            },
          }))}
        />
      )}
    </JobPage>
  );
});
