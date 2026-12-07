import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { BandEditor } from "@/components/admin/band-editor/band-editor";
import { PersonEditor } from "@/components/admin/person-editor/person-editor";
import { PlaceEditor } from "@/components/admin/place-editor/place-editor";
import { SourceEditor } from "@/components/admin/source-editor/source-editor";
import { RecordDelete } from "@/components/admin/record-editor/record-delete";
import { RecordMerge } from "@/components/admin/record-editor/record-merge";
import { MergedLine } from "@/components/admin/merged-line";
import { ButtonLink } from "@/components/admin/ui/components";
import { WorkEditor } from "@/components/admin/work-editor/work-editor";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { getBandEditData } from "@/lib/data/bands/edit";
import { getPersonEditData } from "@/lib/data/people/edit";
import { getPlaceEditData } from "@/lib/data/places/edit";
import { getSourceEditData } from "@/lib/data/sources/edit";
import { getWorkEditData } from "@/lib/data/works/edit";
import { loadDraft } from "@/lib/data/drafts";
import { mergedRecordLine } from "@/lib/data/records/merge-record";
import { ENTITY_CONFIGS, entityKindOf } from "@/lib/entity-lists";
import { parseId } from "@/lib/ids";
import { typeOfAdminPath } from "@/lib/record-links";
import { recordDraftKey, type DraftKind } from "@/lib/validation/drafts";

export const metadata = { title: "Edit record" };

/** Each editable kind of the address, with the kind of its draft. */
const DRAFT_KIND_OF: Record<string, DraftKind> = { works: "work", people: "person", bands: "band", places: "place", sources: "source" };

type Recent = Awaited<ReturnType<typeof recentEvidence>>;

/** The editor of a kind: its heading and the editor itself, or null when the record does not exist. */
async function editorOf(kind: string, id: number, recent: Recent, kept: unknown, merged: ReactNode): Promise<{ title: string; editor: ReactNode; framed: boolean; publicHref?: string } | null> {
  // A work and a person open in the record frame (HSA-437), which draws the merged line itself.
  if (kind === "works") {
    const work = await getWorkEditData(id);
    return work && { title: work.title, framed: true, publicHref: work.publicHref ?? undefined, editor: <WorkEditor data={work} recent={recent} kept={kept} merged={merged} /> };
  }
  if (kind === "people") {
    const person = await getPersonEditData(id);
    return person && { title: person.name, framed: true, publicHref: person.publicHref ?? undefined, editor: <PersonEditor data={person} recent={recent} kept={kept} merged={merged} /> };
  }
  if (kind === "places") {
    const place = await getPlaceEditData(id);
    return place && { title: place.name, framed: false, editor: <PlaceEditor data={place} recent={recent} kept={kept} /> };
  }
  if (kind === "sources") {
    const source = await getSourceEditData(id);
    return source && { title: source.name, framed: false, editor: <SourceEditor data={source} recent={recent} kept={kept} /> };
  }
  const band = await getBandEditData(id);
  return band && { title: band.name, framed: false, editor: <BandEditor data={band} recent={recent} kept={kept} /> };
}

/**
 * The editor of one record, at `/admin/<kind>/<id>`: a work, a person, a band, a place or a source. The HTTP 404 for an unknown ID comes from `src/proxy.ts`, as for the review page.
 */
/** The line after a merge into this record (HSA-403): which record went, with its Undo. */
async function RecordMergedLine({ type, id, changesetId, noun }: { type: string; id: number; changesetId: number; noun: string }) {
  const line = await mergedRecordLine(type, id, changesetId);
  return line ? <MergedLine {...line} noun={noun} /> : null;
}

async function EditRecord({ params, searchParams }: Pick<PageProps<"/admin/[kind]/[id]">, "params" | "searchParams">) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const { kind, id: idText } = await params;
  const id = parseId(idText);
  const draftKind = Object.hasOwn(DRAFT_KIND_OF, kind) ? DRAFT_KIND_OF[kind] : null;
  if (!draftKind || id === null) notFound();
  const kept = await loadDraft(user, { kind: draftKind, key: recordDraftKey(id) });
  const recent = await recentEvidence(user.id);
  const type = typeOfAdminPath(kind);
  const entityKind = entityKindOf(kind);
  if (!type || !entityKind) notFound();
  const noun = ENTITY_CONFIGS[entityKind].singular;
  const raw = (await searchParams).merged;
  const mergedId = typeof raw === "string" ? parseId(raw) : null;
  const merged = mergedId !== null ? <RecordMergedLine type={type} id={id} changesetId={mergedId} noun={noun} /> : null;
  const found = await editorOf(kind, id, recent, kept, merged);
  if (!found) notFound();
  if (found.framed) {
    return (
      <AdminShell title={`Edit ${found.title}`} publicHref={found.publicHref} paned bare>
        {found.editor}
      </AdminShell>
    );
  }
  return (
    <AdminShell title={`Edit ${found.title}`} paned>
      {merged}
      <p className="flex flex-wrap items-center gap-2">
        {/* The list is beside the record (HSA-435). */}
        {/* A work's versions, passages and variants are on its lyric page (HSA-369). */}
        {kind === "works" ? <ButtonLink href={`/admin/works/${id}/lyrics`}>Lyrics ↗</ButtonLink> : null}
        {/* The record with everything that hangs from it, in one change (HSA-402). */}
        {/* Into another record of its kind, with a review of what moves (HSA-403). */}
        <RecordMerge type={type} id={id} noun={noun} listPath={`/admin/${kind}`} recent={recent} />
        <RecordDelete type={type} id={id} noun={noun} listPath={`/admin/${kind}`} recent={recent} />
      </p>
      <p>One save is one change on the Changes page, with its evidence. You can undo it there.</p>
      {found.editor}
    </AdminShell>
  );
}

export default function RecordEditorPage({ params, searchParams }: PageProps<"/admin/[kind]/[id]">) {
  return (
    <Suspense fallback={<RecordLoading />}>
      <EditRecord params={params} searchParams={searchParams} />
    </Suspense>
  );
}
