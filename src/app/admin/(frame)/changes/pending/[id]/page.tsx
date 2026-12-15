import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { discardPendingPreviewAction } from "@/app/admin/(frame)/changes/pending/actions";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { JobCard, JobPage } from "@/components/admin/job-page";
import { PendingApplyForm } from "@/components/admin/pending-apply-form";
import { PreviewWarnings } from "@/components/admin/preview-warnings";
import { ReadoutView } from "@/components/admin/readout-view";
import { Button, Message, TextLink } from "@/components/admin/ui/components";
import { getPendingPreview, type PendingPreview } from "@/lib/data/changes/pending";
import { parseId } from "@/lib/ids";

export const metadata = { title: "Open preview" };

const utc = (date: Date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

function Status({ preview }: { preview: PendingPreview }) {
  if (preview.state === "applied") {
    return (
      <Message tone="success">
        <p>
          This change was applied.{" "}
          <TextLink href={`/admin/changes?page=${preview.appliedPage ?? 1}&change=${preview.id}`}>Read it in the applied changes</TextLink>
        </p>
      </Message>
    );
  }
  if (preview.state === "expired") return <Message tone="info">This preview expired{preview.expiresAt ? ` at ${utc(preview.expiresAt)}` : ""}. The agent must make a new one.</Message>;
  if (preview.state === "used") return <Message tone="info">The apply token of this preview was used, but the apply did not finish. Nothing was saved. The agent must make a new preview.</Message>;
  if (preview.state === "discarded") return <Message tone="info">This preview was discarded. Nothing was saved.</Message>;
  return (
    <>
      <Message tone="info">This preview is open. It expires at {preview.expiresAt ? utc(preview.expiresAt) : "an unknown time"}. Nothing is saved yet.</Message>
      <PreviewWarnings warnings={preview.warnings} noun="preview" />
    </>
  );
}

/** Apply the open preview as one change, or discard it. The cards above are what the apply writes. */
function Decide({ id, canApply }: { id: number; canApply: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {canApply ? <PendingApplyForm id={id} /> : null}
      <form action={discardPendingPreviewAction}>
        <input type="hidden" name="changesetId" value={id} />
        <Button type="submit" variant="danger">
          Discard this preview
        </Button>
      </form>
    </div>
  );
}

async function PendingPreviewView({ params }: { params: PageProps<"/admin/changes/pending/[id]">["params"] }) {
  // Sign-in first: nothing is read before this call.
  await requireAdminPage();
  const id = parseId((await params).id);
  if (id === null) notFound();
  const preview = await getPendingPreview(id);
  if (!preview) notFound();
  return (
    <JobPage job="changes" active="previews" title="Changes">
      <JobCard id="preview" title={preview.counts}>
        <TextLink href="/admin/changes/pending">‹ Back to the previews</TextLink>
        <Status preview={preview} />
        <p>
          By {preview.userEmail ?? "unknown"} ({preview.userRole}). Evidence: {preview.evidence}. Made {utc(preview.createdAt)}.
        </p>
        {preview.readout ? <ReadoutView readout={preview.readout} /> : null}
        {preview.state === "open" ? <Decide id={preview.id} canApply={preview.readout !== null} /> : null}
      </JobCard>
    </JobPage>
  );
}

export default function PendingPreviewPage({ params }: PageProps<"/admin/changes/pending/[id]">) {
  return (
    <Suspense fallback={<RecordLoading />}>
      <PendingPreviewView params={params} />
    </Suspense>
  );
}
