import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { ButtonLink } from "@/components/admin/ui/components";
import { ShowEditor } from "@/components/admin/show-editor/show-editor";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { loadDraft } from "@/lib/data/drafts";
import { getShowEditData } from "@/lib/data/shows/edit";
import { parseId } from "@/lib/ids";
import { recordDraftKey } from "@/lib/validation/drafts";

export const metadata = { title: "Edit show" };

/** The HTTP 404 for a bad or unknown ID comes from `src/proxy.ts`, as for the review page. */
async function EditShow({ params }: { params: PageProps<"/admin/shows/[id]/edit">["params"] }) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const id = parseId((await params).id);
  if (id === null) notFound();
  const show = await getShowEditData(id);
  if (!show) notFound();
  const recent = await recentEvidence(user.id);
  const kept = await loadDraft(user, { kind: "show", key: recordDraftKey(show.id) });
  return (
    <AdminShell title={`Edit ${show.title}`}>
      <p className="flex flex-wrap gap-2">
        <ButtonLink href={`/admin/shows/${show.id}`}>Review this show</ButtonLink>
        {show.publicHref ? (
          <ButtonLink href={show.publicHref} variant="quiet">
            Public page
          </ButtonLink>
        ) : null}
      </p>
      <p>Your edits wait in a draft, kept on the server: it opens again on any device. Nothing saves until you save the draft. One save is one change on the Changes page, with its evidence.</p>
      <ShowEditor show={show} recent={recent} kept={kept} />
    </AdminShell>
  );
}

export default function EditShowPage({ params }: PageProps<"/admin/shows/[id]/edit">) {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <EditShow params={params} />
    </Suspense>
  );
}
