import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { BandEditor } from "@/components/admin/band-editor/band-editor";
import { PersonEditor } from "@/components/admin/person-editor/person-editor";
import { PlaceEditor } from "@/components/admin/place-editor/place-editor";
import { SourceEditor } from "@/components/admin/source-editor/source-editor";
import { MergedLine } from "@/components/admin/merged-line";
import { WorkEditor } from "@/components/admin/work-editor/work-editor";
import { searchParamsOf } from "@/lib/admin-index";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { indexSteps, type IndexSteps } from "@/lib/data/index-steps";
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

/** What every editor takes besides its record: the recent evidence, the kept draft, the merged line and the previous and next records. */
interface Extras {
  recent: Awaited<ReturnType<typeof recentEvidence>>;
  kept: unknown;
  merged: ReactNode;
  steps: IndexSteps;
}

/** The editor of a kind: its heading and the editor itself, or null when the record does not exist. */
async function editorOf(kind: string, id: number, extras: Extras): Promise<{ title: string; editor: ReactNode } | null> {
  // Every kind opens in the record frame (HSA-437, HSA-449), which draws the merged line and the one record header itself.
  if (kind === "works") {
    const work = await getWorkEditData(id);
    return work && { title: work.title, editor: <WorkEditor data={work} {...extras} /> };
  }
  if (kind === "people") {
    const person = await getPersonEditData(id);
    return person && { title: person.name, editor: <PersonEditor data={person} {...extras} /> };
  }
  if (kind === "places") {
    const place = await getPlaceEditData(id);
    return place && { title: place.name, editor: <PlaceEditor data={place} {...extras} /> };
  }
  if (kind === "sources") {
    const source = await getSourceEditData(id);
    return source && { title: source.name, editor: <SourceEditor data={source} {...extras} /> };
  }
  const band = await getBandEditData(id);
  return band && { title: band.name, editor: <BandEditor data={band} {...extras} /> };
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
  const query = await searchParams;
  const raw = query.merged;
  const mergedId = typeof raw === "string" ? parseId(raw) : null;
  const merged = mergedId !== null ? <RecordMergedLine type={type} id={id} changesetId={mergedId} noun={noun} /> : null;
  // HSA-516: the previous and next records of the index the record was opened from.
  const steps = await indexSteps(`/admin/${kind}/${id}`, searchParamsOf(query));
  const found = await editorOf(kind, id, { recent, kept, merged, steps });
  if (!found) notFound();
  return (
    <AdminShell title={`Edit ${found.title}`} paned shell>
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
