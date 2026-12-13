import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { NewShowForm } from "@/components/admin/show-editor/new-show-form";
import { recentEvidence } from "@/lib/data/changes/admin-save";

export const metadata = { title: "Shows" };

/**
 * The record pane of the shows with no show open (HSA-439). The list is in the layout. "+ New show"
 * comes here with `?new=1`: the new show's form opens in this pane, and a good save opens the show.
 */
async function EmptyShow({ searchParams }: Pick<PageProps<"/admin/shows">, "searchParams">) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const adding = (await searchParams).new === "1";
  const recent = adding ? await recentEvidence(user.id) : [];
  return (
    <AdminShell title="Shows" paned bare={adding}>
      {adding ? <NewShowForm recent={recent} /> : <p>Pick a show from the list to edit it, or use “+ New show” to make one.</p>}
    </AdminShell>
  );
}

export default function ShowsPage({ searchParams }: PageProps<"/admin/shows">) {
  return (
    <Suspense fallback={<RecordLoading />}>
      <EmptyShow searchParams={searchParams} />
    </Suspense>
  );
}
