import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { ReadoutView } from "@/components/admin/readout-view";
import { Button, Message, TextLink } from "@/components/admin/ui/components";
import { changesetExists } from "@/lib/data/changes/pending";
import { dryRunUndo } from "@/lib/data/changes/undo";
import { parseId } from "@/lib/ids";
import { undoChangeAction } from "@/app/admin/changes/undo-action";

export const metadata = { title: "Undo a change" };

async function UndoView({ params }: { params: PageProps<"/admin/changes/[id]/undo">["params"] }) {
  // Sign-in first: nothing is read before this call.
  const admin = await requireAdminPage();
  const id = parseId((await params).id);
  if (id === null || !(await changesetExists(id))) notFound();
  const { readout, messages } = await dryRunUndo(admin, id);
  return (
    <AdminShell title={`Undo change ${id}`}>
      {messages.length > 0 ? (
        <Message tone="error">
          <p>This change cannot be undone now:</p>
          <ul className="list-disc pl-6">
            {messages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </Message>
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
        <TextLink href={`/admin/changes#change-${id}`}>Back to the changes</TextLink>
      </p>
    </AdminShell>
  );
}

export default function UndoPage({ params }: PageProps<"/admin/changes/[id]/undo">) {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <UndoView params={params} />
    </Suspense>
  );
}
