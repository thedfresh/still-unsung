import Link from "next/link";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { IndexGrid, ROW_ABOVE_CLASS, ROW_LINK_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { JobPage } from "@/components/admin/job-page";
import { Button } from "@/components/admin/ui/components";
import { discardKeptDraftAction } from "@/app/admin/(frame)/changes/drafts/actions";
import { draftHref, draftTitle } from "@/lib/draft-links";
import { listDrafts } from "@/lib/data/drafts";

export const metadata = { title: "Drafts" };

const utc = (date: Date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

/** The drafts' columns (HSA-541): when it was kept, the record it edits, and Discard. */
const COLUMNS: readonly GridColumn[] = [
  { key: "kept", label: "Kept", width: "11rem" },
  { key: "draft", label: "Draft of", width: "minmax(0px, 1fr)" },
  { key: "discard", label: "Discard", width: "7rem" },
];

/** The Drafts tab (HSA-438): the unsaved work the signed-in admin kept, newest first. */
async function Drafts() {
  const admin = await requireAdminPage();
  const drafts = await listDrafts(admin);
  return (
    <JobPage
      job="changes"
      active="drafts"
      title="Changes"
      intro="The unsaved work that you kept, newest first. Only you see your drafts. Open one to go on in its editor, from any device. A discard clears the draft and does not change the record."
    >
      {drafts.length === 0 ? (
        <p>You keep no drafts.</p>
      ) : (
        <IndexGrid
          label="Your drafts"
          columns={COLUMNS}
          current={null}
          // A draft has no number of its own: its place in the list is its row's id.
          rows={drafts.map((draft, at) => {
            const title = draftTitle(draft.kind, draft.key, draft.name);
            return {
              id: at,
              cells: {
                kept: <span className="tabular-nums">{utc(draft.updatedAt)}</span>,
                draft: (
                  <Link href={draftHref(draft.kind, draft.key)} className={`${ROW_LINK_CLASS} block truncate`}>
                    {title}
                  </Link>
                ),
                discard: (
                  <form action={discardKeptDraftAction} className={ROW_ABOVE_CLASS}>
                    <input type="hidden" name="kind" value={draft.kind} />
                    <input type="hidden" name="key" value={draft.key} />
                    <Button type="submit" variant="danger" className="min-h-9">
                      Discard<span className="sr-only"> the draft of {title}</span>
                    </Button>
                  </form>
                ),
              },
            };
          })}
        />
      )}
    </JobPage>
  );
}

export default function DraftsPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <Drafts />
    </Suspense>
  );
}
