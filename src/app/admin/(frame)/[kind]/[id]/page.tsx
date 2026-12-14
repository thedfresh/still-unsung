import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { BandEditor } from "@/components/admin/band-editor/band-editor";
import { PersonEditor } from "@/components/admin/person-editor/person-editor";
import { PlaceEditor } from "@/components/admin/place-editor/place-editor";
import { SourceEditor } from "@/components/admin/source-editor/source-editor";
import { MergedLine } from "@/components/admin/merged-line";
import { SongPerformance } from "@/components/admin/show-editor/song-performance";
import { WorkEditor, type OpenPerformance } from "@/components/admin/work-editor/work-editor";
import { PLAY_PARAM, performanceHref, searchParamsOf } from "@/lib/admin-index";
import { getShowEditData } from "@/lib/data/shows/edit";
import type { CurrentUser } from "@/lib/roles";
import { openSongPerformance } from "@/lib/shows/segment-panel";
import type { WorkEditData } from "@/lib/works/edit-types";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { indexSteps, type IndexSteps } from "@/lib/data/index-steps";
import { getBandEditData } from "@/lib/data/bands/edit";
import { getPersonEditData } from "@/lib/data/people/edit";
import { getPlaceEditData } from "@/lib/data/places/edit";
import { getSourceEditData } from "@/lib/data/sources/edit";
import { getWorkEditData } from "@/lib/data/works/edit";
import { keptDraftKeys, loadDraft } from "@/lib/data/drafts";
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

/**
 * The performance a song's address opens beside its list (`?play=`, HSA-535): the show's segment
 * panel on that row, with the show's draft as the show page keeps it. Null for none.
 */
async function songPerformance(work: WorkEditData, query: URLSearchParams, user: CurrentUser, recent: Extras["recent"]): Promise<OpenPerformance | null> {
  const path = `/admin/works/${work.id}`;
  const open = openSongPerformance(work.performances, parseId(query.get(PLAY_PARAM)), (segmentId) => performanceHref(path, query, segmentId));
  const show = open ? await getShowEditData(open.performance.showId) : null;
  if (!open || !show) return null;
  const kept = await loadDraft(user, { kind: "show", key: recordDraftKey(show.id) });
  // One component per show: another show's performance starts from that show's draft.
  return { segmentId: open.performance.segmentId, panel: <SongPerformance key={show.id} show={show} kept={kept} recent={recent} workId={work.id} workTitle={work.title} rows={work.performances.filter((one) => one.showId === show.id)} {...open} /> };
}

/** The shows of a song's performances that hold a kept draft of the user's: the list marks their rows (HSA-535). One query. */
async function showsWithKeptDrafts(work: WorkEditData, user: CurrentUser): Promise<number[]> {
  const showIds = [...new Set(work.performances.map((one) => one.showId))];
  const kept = await keptDraftKeys(user, "show", showIds.map(recordDraftKey));
  return showIds.filter((showId) => kept.has(recordDraftKey(showId)));
}

/** The editor of a kind: its heading and the editor itself, or null when the record does not exist. */
async function editorOf(kind: string, id: number, extras: Extras, page: { user: CurrentUser; query: URLSearchParams }): Promise<{ title: string; editor: ReactNode } | null> {
  // Every kind opens in the record frame (HSA-437, HSA-449), which draws the merged line and the one record header itself.
  if (kind === "works") {
    const work = await getWorkEditData(id);
    if (!work) return null;
    const [performance, keptShows] = await Promise.all([songPerformance(work, page.query, page.user, extras.recent), showsWithKeptDrafts(work, page.user)]);
    return { title: work.title, editor: <WorkEditor data={work} {...extras} performance={performance} keptShows={keptShows} /> };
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
  const found = await editorOf(kind, id, { recent, kept, merged, steps }, { user, query: searchParamsOf(query) });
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
