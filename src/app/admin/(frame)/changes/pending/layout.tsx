import type { ReactNode } from "react";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { ChangesList } from "@/components/admin/changes/changes-list";
import { ListLayout } from "@/components/admin/list-layout";
import { listPendingPreviews } from "@/lib/data/changes/pending";

const utc = (date: Date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

/** The list pane of the Previews tab. It reads after its own sign-in check, because a layout is not a gate. */
async function PreviewsPane() {
  await requireAdminPage();
  const previews = await listPendingPreviews();
  return (
    <ChangesList
      active="previews"
      intro="Changes that an agent proposed and nobody applied yet, newest first."
      empty="No open previews."
      rows={previews.map((preview) => ({
        id: String(preview.id),
        href: `/admin/changes/pending/${preview.id}`,
        title: preview.counts,
        meta: `By ${preview.userEmail ?? "unknown"}. Evidence: ${preview.evidence}. Made ${utc(preview.createdAt)}. Expires ${utc(preview.expiresAt)}.`,
      }))}
    />
  );
}

/** The Previews tab (HSA-438): the open previews in the list pane, the open one in the record pane. */
export default function PreviewsLayout({ children }: { children: ReactNode }) {
  return <ListLayout pane={<PreviewsPane />}>{children}</ListLayout>;
}
