import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { NewShowForm } from "@/components/admin/show-editor/new-show-form";
import { ShowsIndex } from "@/components/admin/show-list/shows-index";
import { recentEvidence } from "@/lib/data/changes/admin-save";

export const metadata = { title: "Shows" };

/**
 * The Shows index at the full width (HSA-502). It sits on the sand ground, its grid a card of its
 * own, and draws its own h1 (HSA-530). "+ New show" comes here with `?new=1`: the new show's form
 * opens in place of the index, and a good save opens the show.
 */
async function Shows({ searchParams }: Pick<PageProps<"/admin/shows">, "searchParams">) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const adding = (await searchParams).new === "1";
  const recent = adding ? await recentEvidence(user.id) : [];
  return (
    <AdminShell title="Shows" paned bare={adding} shell={!adding}>
      {adding ? (
        <NewShowForm recent={recent} />
      ) : (
        <Suspense fallback={<p role="status">Loading…</p>}>
          <ShowsIndex />
        </Suspense>
      )}
    </AdminShell>
  );
}

export default function ShowsPage({ searchParams }: PageProps<"/admin/shows">) {
  return (
    <Suspense fallback={<RecordLoading />}>
      <Shows searchParams={searchParams} />
    </Suspense>
  );
}
