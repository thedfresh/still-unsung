import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { ShowEditor } from "@/components/admin/show-editor/show-editor";
import { ShowReviewView } from "@/components/admin/show-review/show-review";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { openProposalsForShow } from "@/lib/data/changes/pending";
import { loadDraft } from "@/lib/data/drafts";
import { getShowEditData } from "@/lib/data/shows/edit";
import { getShowReview } from "@/lib/data/shows/review";
import { parseId } from "@/lib/ids";
import { recordDraftKey } from "@/lib/validation/drafts";

export const metadata = { title: "Show" };

/**
 * The show editor, at `/admin/shows/<id>`: the one address of the show. The read-only facts that
 * the editor does not hold are its "Stored facts" tab. The HTTP 404 for a bad or unknown ID comes from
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
  // HSA-232: an agent's open proposals on this show: the top bar's notice and its drawer.
  const proposals = await openProposalsForShow(show.id);
  return (
    <AdminShell title={`Edit ${show.title}`} wide paned publicHref={show.publicHref ?? undefined}>
      <ShowEditor
        show={show}
        recent={recent}
        kept={kept}
        proposals={proposals}
        stored={
          <>
            <p className="text-small">Read-only: the show as stored, in reading order, with where each part came from. Parts marked (private) are for admins only.</p>
            <ShowReviewView show={review} />
          </>
        }
      />
    </AdminShell>
  );
}

export default function ShowEditorPage({ params }: PageProps<"/admin/shows/[id]">) {
  return (
    <Suspense fallback={<RecordLoading />}>
      <ShowEditorBody params={params} />
    </Suspense>
  );
}
