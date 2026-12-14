import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { EntityIndex } from "@/components/admin/catalogue/entity-index";
import { SongsIndex } from "@/components/admin/catalogue/songs-index";
import { NewRecordForm } from "@/components/admin/new-record-form";
import { adminJob } from "@/lib/admin-nav";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { ENTITY_CONFIGS, entityKindOf } from "@/lib/entity-lists";

export const metadata = { title: "Records" };

/**
 * The index of a catalogue kind at the full width (HSA-502). "+ New" and the index's "Make it as a
 * new … instead" line come here with `?new=1` (and `name`, the typed search): the new record's
 * form opens in place of the index, and a good save opens its editor.
 */
async function KindIndex({ params, searchParams }: PageProps<"/admin/[kind]">) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const kind = entityKindOf((await params).kind);
  if (!kind) notFound();
  const config = ENTITY_CONFIGS[kind];
  const query = await searchParams;
  const adding = query.new === "1";
  const name = typeof query.name === "string" ? query.name.slice(0, 100) : "";
  const recent = adding ? await recentEvidence(user.id) : [];
  // The song list sits on the sand ground, its grid a card of its own, and draws its own h1 (HSA-531).
  const songs = kind === "works" && !adding;
  return (
    // The top bar's word for the kind: "Songs" for the works.
    <AdminShell title={adminJob(kind).label} paned bare={adding} shell={songs}>
      {adding ? (
        // A record made before any show uses it (HSA-401).
        <NewRecordForm key={name} kind={config.newKind} word={config.newWord} editorPath={`/admin/${kind}`} recent={recent} initialName={name} />
      ) : (
        <Suspense fallback={<p role="status">Loading…</p>}>{songs ? <SongsIndex /> : <EntityIndex kind={kind} />}</Suspense>
      )}
    </AdminShell>
  );
}

export default function Page(props: PageProps<"/admin/[kind]">) {
  return (
    <Suspense fallback={<RecordLoading />}>
      <KindIndex {...props} />
    </Suspense>
  );
}
