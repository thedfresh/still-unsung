import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { ButtonLink } from "@/components/admin/ui/components";
import { ShowEditor } from "@/components/admin/show-editor/show-editor";
import { ShowReviewView } from "@/components/admin/show-review/show-review";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { loadDraft } from "@/lib/data/drafts";
import { getShowEditData } from "@/lib/data/shows/edit";
import { getShowReview } from "@/lib/data/shows/review";
import { parseId } from "@/lib/ids";
import { recordDraftKey } from "@/lib/validation/drafts";

export const metadata = { title: "Show" };

/**
 * The show editor, at `/admin/shows/<id>`: the one address of the show. The read-only facts that
 * the editor does not hold follow it. The HTTP 404 for a bad or unknown ID comes from
 * `src/proxy.ts`, which runs before the page renders.
 */
async function ShowEditorBody({ params }: { params: PageProps<"/admin/shows/[id]">["params"] }) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const id = parseId((await params).id);
  if (id === null) notFound();
  const show = await getShowEditData(id);
  if (!show) notFound();
  const review = await getShowReview(id);
  if (!review) notFound();
  const recent = await recentEvidence(user.id);
  const kept = await loadDraft(user, { kind: "show", key: recordDraftKey(show.id) });
  return (
    <AdminShell title={`Edit ${show.title}`}>
      {show.publicHref ? (
        <p className="flex flex-wrap gap-2">
          <ButtonLink href={show.publicHref} variant="quiet">
            Public page
          </ButtonLink>
        </p>
      ) : null}
      <p>Your edits wait in a draft, kept on the server: it opens again on any device. Nothing saves until you save the draft. One save is one change on the Changes page, with its evidence.</p>
      <ShowEditor show={show} recent={recent} kept={kept} />
      <section aria-labelledby="read-only-heading" className="flex flex-col gap-3">
        <h2 id="read-only-heading" className="text-xl font-semibold">
          Facts kept elsewhere
        </h2>
        <p>Read-only: the show as stored, in reading order, with where each part came from. Parts marked (private) are for admins only.</p>
        <ShowReviewView show={review} />
      </section>
    </AdminShell>
  );
}

export default function ShowEditorPage({ params }: PageProps<"/admin/shows/[id]">) {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <ShowEditorBody params={params} />
    </Suspense>
  );
}
