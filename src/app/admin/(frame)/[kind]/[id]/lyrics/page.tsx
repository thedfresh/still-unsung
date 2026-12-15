import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { LyricsEditor, type DeclareAsk } from "@/components/admin/lyrics-editor/lyrics-editor";
import type { JoinedOpen } from "@/components/admin/lyrics-editor/use-joined-lyrics-draft";
import { searchParamsOf } from "@/lib/admin-index";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { indexSteps } from "@/lib/data/index-steps";
import { loadDraft } from "@/lib/data/drafts";
import { editedShowLine } from "@/lib/data/labels";
import { getLyricsEditData } from "@/lib/data/lyrics/editor";
import { getShowEditData } from "@/lib/data/shows/edit";
import { ROW_KEY } from "@/lib/drafts/joined";
import { parseId } from "@/lib/ids";
import { recordDraftKey } from "@/lib/validation/drafts";

export const metadata = { title: "Lyrics" };

type Route = PageProps<"/admin/[kind]/[id]/lyrics">;

/** `?declare=1` opens the page with a new variant declared (HSA-371), on `&version=<id>` when given. */
function declareAsk(query: Awaited<Route["searchParams"]>): DeclareAsk | null {
  if (query.declare !== "1") return null;
  return { versionId: typeof query.version === "string" ? parseId(query.version) : null };
}

/**
 * A work's lyric page, at `/admin/works/<id>/lyrics` (HSA-369): its versions of the words and of
 * the tune, the opened version, and where it varied. Only a work has one; any other kind is not
 * found. It lives under `[kind]`, never in a static `works` folder, which would hide `[kind]` for
 * every work editor address. The HTTP 404 for an unknown ID comes from `src/proxy.ts`.
 */
async function LyricsPage({ params, searchParams }: Pick<Route, "params" | "searchParams">) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const route = await params;
  // Only a work has a lyric page.
  const id = route.kind === "works" ? parseId(route.id) : null;
  if (id === null) notFound();
  const data = await getLyricsEditData(id);
  if (!data) notFound();
  const [kept, recent, query] = await Promise.all([loadDraft(user, { kind: "lyrics", key: recordDraftKey(id) }), recentEvidence(user.id), searchParams]);
  const joined = await joinedOpen(user, query, kept);
  // HSA-516: the previous and next songs' lyric pages, through the Songs index the work was opened from.
  const steps = await indexSteps(`/admin/works/${id}/lyrics`, searchParamsOf(query));
  return (
    // The record shell (HSA-540): its list card and panel are cards of their own.
    <AdminShell title={`Lyrics of ${data.title}`} paned shell>
      {/* A save reads the work (and the show) again: the editor starts over from the stored records. */}
      <LyricsEditor key={JSON.stringify([data, joined?.show ?? null])} data={data} recent={recent} kept={kept} declare={declareAsk(query)} joined={joined} steps={steps} />
    </AdminShell>
  );
}

/**
 * `?show=<id>&row=<key>` (HSA-373): the page opens in that show's draft, from that row. A show
 * that does not exist leaves the page on its own draft.
 */
async function joinedOpen(user: Awaited<ReturnType<typeof requireAdminPage>>, query: Awaited<Route["searchParams"]>, standalone: unknown): Promise<JoinedOpen | null> {
  const showId = typeof query.show === "string" ? parseId(query.show) : null;
  if (showId === null) return null;
  const show = await getShowEditData(showId);
  if (!show) return null;
  const row = typeof query.row === "string" && ROW_KEY.test(query.row) ? query.row : null;
  const kept = await loadDraft(user, { kind: "show", key: recordDraftKey(showId) });
  return { show, showLine: editedShowLine(show), row, kept, standalone };
}

export default function LyricsRoute({ params, searchParams }: Route) {
  return (
    <Suspense fallback={<RecordLoading />}>
      <LyricsPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
