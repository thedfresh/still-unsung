import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { JobCard, JobPage } from "@/components/admin/job-page";
import { ReadoutView } from "@/components/admin/readout-view";
import { Button, TextLink } from "@/components/admin/ui/components";
import { UndoRefusal } from "@/components/admin/undo-refusal";
import { changesetExists } from "@/lib/data/changes/pending";
import { dryRunUndo } from "@/lib/data/changes/undo";
import { parseId } from "@/lib/ids";
import { changeHref } from "@/lib/record-links";
import { undoChangeAction } from "@/app/admin/(frame)/changes/undo-action";

export const metadata = { title: "Undo a change" };

async function UndoView({ params }: { params: PageProps<"/admin/changes/[id]/undo">["params"] }) {
  // Sign-in first: nothing is read before this call.
  const admin = await requireAdminPage();
  const id = parseId((await params).id);
  if (id === null || !(await changesetExists(id))) notFound();
  const { readout, messages } = await dryRunUndo(admin, id);
  return (
    <JobPage job="changes" active="log" title="Changes">
      <JobCard id="undo" title={`Undo change ${id}`}>
      {messages.length > 0 ? (
        <UndoRefusal title="This change cannot be undone now:" messages={messages} />
      ) : (
        <>
          <p>The undo reverses the whole change. It changes the records below. Nothing is saved until you confirm.</p>
          {readout ? <ReadoutView readout={readout} /> : null}
          <form action={undoChangeAction}>
            <input type="hidden" name="changesetId" value={id} />
            <Button type="submit" variant="danger">
              Confirm undo
            </Button>
          </form>
        </>
      )}
      <p>
        <TextLink href={changeHref(id)}>Back to the changes</TextLink>
      </p>
      </JobCard>
    </JobPage>
  );
}

export default function UndoPage({ params }: PageProps<"/admin/changes/[id]/undo">) {
  return (
    <Suspense fallback={<RecordLoading />}>
      <UndoView params={params} />
    </Suspense>
  );
}
