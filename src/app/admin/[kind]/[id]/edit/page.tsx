import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { BandEditor } from "@/components/admin/band-editor/band-editor";
import { PersonEditor } from "@/components/admin/person-editor/person-editor";
import { PlaceEditor } from "@/components/admin/place-editor/place-editor";
import { SourceEditor } from "@/components/admin/source-editor/source-editor";
import { ButtonLink } from "@/components/admin/ui/components";
import { WorkEditor } from "@/components/admin/work-editor/work-editor";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { getBandEditData } from "@/lib/data/bands/edit";
import { getPersonEditData } from "@/lib/data/people/edit";
import { getPlaceEditData } from "@/lib/data/places/edit";
import { getSourceEditData } from "@/lib/data/sources/edit";
import { getWorkEditData } from "@/lib/data/works/edit";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Edit record" };

const EDITABLE_KINDS = ["works", "people", "bands", "places", "sources"];

type Recent = Awaited<ReturnType<typeof recentEvidence>>;

/** The editor of a kind: its heading and the editor itself, or null when the record does not exist. */
async function editorOf(kind: string, id: number, recent: Recent): Promise<{ title: string; editor: ReactNode } | null> {
  if (kind === "works") {
    const work = await getWorkEditData(id);
    return work && { title: work.title, editor: <WorkEditor data={work} recent={recent} /> };
  }
  if (kind === "people") {
    const person = await getPersonEditData(id);
    return person && { title: person.name, editor: <PersonEditor data={person} recent={recent} /> };
  }
  if (kind === "places") {
    const place = await getPlaceEditData(id);
    return place && { title: place.name, editor: <PlaceEditor data={place} recent={recent} /> };
  }
  if (kind === "sources") {
    const source = await getSourceEditData(id);
    return source && { title: source.name, editor: <SourceEditor data={source} recent={recent} /> };
  }
  const band = await getBandEditData(id);
  return band && { title: band.name, editor: <BandEditor data={band} recent={recent} /> };
}

/**
 * The editor of one record: a work, a person, a band, a place or a source, on one address pattern. The HTTP 404 for an unknown ID comes from `src/proxy.ts`, as for the review page.
 */
async function EditRecord({ params }: { params: PageProps<"/admin/[kind]/[id]/edit">["params"] }) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const { kind, id: idText } = await params;
  const id = parseId(idText);
  if (!EDITABLE_KINDS.includes(kind) || id === null) notFound();
  const found = await editorOf(kind, id, await recentEvidence(user.id));
  if (!found) notFound();
  return (
    <AdminShell title={`Edit ${found.title}`}>
      {kind === "sources" ? null : (
        <p className="flex flex-wrap gap-2">
          <ButtonLink href={`/admin/${kind}/${id}`}>Read-only page</ButtonLink>
        </p>
      )}
      <p>One save is one change on the Changes page, with its evidence. You can undo it there.</p>
      {found.editor}
    </AdminShell>
  );
}

export default function EditRecordPage({ params }: PageProps<"/admin/[kind]/[id]/edit">) {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <EditRecord params={params} />
    </Suspense>
  );
}
