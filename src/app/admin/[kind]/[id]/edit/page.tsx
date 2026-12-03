import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { ButtonLink } from "@/components/admin/ui/components";
import { WorkEditor } from "@/components/admin/work-editor/work-editor";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { getWorkEditData } from "@/lib/data/works/edit";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Edit record" };

/**
 * The editor of one record. Only works have one so far; the other kinds get theirs later, on the
 * same address. The HTTP 404 for an unknown ID comes from `src/proxy.ts`, as for the review page.
 */
async function EditRecord({ params }: { params: PageProps<"/admin/[kind]/[id]/edit">["params"] }) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const { kind, id: idText } = await params;
  const id = parseId(idText);
  if (kind !== "works" || id === null) notFound();
  const work = await getWorkEditData(id);
  if (!work) notFound();
  const recent = await recentEvidence(user.id);
  return (
    <AdminShell title={`Edit ${work.title}`}>
      <p className="flex flex-wrap gap-2">
        <ButtonLink href={`/admin/works/${work.id}`}>Read-only page</ButtonLink>
      </p>
      <p>One save is one change on the Changes page, with its evidence. You can undo it there.</p>
      <WorkEditor data={work} recent={recent} />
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
