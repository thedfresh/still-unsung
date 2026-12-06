import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { LyricsEditor } from "@/components/admin/lyrics-editor/lyrics-editor";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { loadDraft } from "@/lib/data/drafts";
import { getLyricsEditData } from "@/lib/data/lyrics/editor";
import { parseId } from "@/lib/ids";
import { recordDraftKey } from "@/lib/validation/drafts";

export const metadata = { title: "Lyrics" };

/**
 * A work's lyric page, at `/admin/works/<id>/lyrics` (HSA-369): its versions of the words and of
 * the tune, the opened version, and where it varied. Only a work has one; any other kind is not
 * found. It lives under `[kind]`, never in a static `works` folder, which would hide `[kind]` for
 * every work editor address. The HTTP 404 for an unknown ID comes from `src/proxy.ts`.
 */
async function LyricsPage({ params }: { params: PageProps<"/admin/[kind]/[id]/lyrics">["params"] }) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const route = await params;
  // Only a work has a lyric page.
  const id = route.kind === "works" ? parseId(route.id) : null;
  if (id === null) notFound();
  const data = await getLyricsEditData(id);
  if (!data) notFound();
  const [kept, recent] = await Promise.all([loadDraft(user, { kind: "lyrics", key: recordDraftKey(id) }), recentEvidence(user.id)]);
  return (
    <AdminShell title={`Lyrics of ${data.title}`} wide>
      {/* A save reads the work again: the editor starts over from the stored versions. */}
      <LyricsEditor key={JSON.stringify(data)} data={data} recent={recent} kept={kept} />
    </AdminShell>
  );
}

export default function LyricsRoute({ params }: PageProps<"/admin/[kind]/[id]/lyrics">) {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <LyricsPage params={params} />
    </Suspense>
  );
}
