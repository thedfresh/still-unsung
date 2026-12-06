import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { LyricsEditor, type DeclareAsk } from "@/components/admin/lyrics-editor/lyrics-editor";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { loadDraft } from "@/lib/data/drafts";
import { getLyricsEditData } from "@/lib/data/lyrics/editor";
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
  return (
    <AdminShell title={`Lyrics of ${data.title}`} wide>
      {/* A save reads the work again: the editor starts over from the stored versions. */}
      <LyricsEditor key={JSON.stringify(data)} data={data} recent={recent} kept={kept} declare={declareAsk(query)} />
    </AdminShell>
  );
}

export default function LyricsRoute({ params, searchParams }: Route) {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <LyricsPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
