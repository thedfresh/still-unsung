"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { deleteShowAction, showDeletePlanAction } from "@/app/admin/shows/delete-show-action";
import { SaveProblems } from "@/components/admin/save-problems";
import { Button, Message } from "@/components/admin/ui/components";
import { TrashIcon } from "@/components/admin/ui/icon-delete";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { useAdminSave } from "@/components/admin/use-admin-save";
import { showAddressWords } from "@/lib/data/wording/evidence";
import type { ShowDeletePlan } from "@/lib/data/shows/delete-show";
import { evidenceOf } from "@/lib/evidence-choice";
import { sameDeleteReview } from "@/lib/shows/delete-review";
import { choiceWords } from "./draft-bar";
import { useEditor } from "./editor-context";

/** The address of the show list after a delete: it says what went, with an Undo link. */
export const deletedListHref = (changesetId: number) => `/admin/shows?deleted=${changesetId}`;

/**
 * "Delete this show…" from the Show ⋯ menu (HSA-393). The review lists what goes with the show,
 * by kind and count, in the words of a set's delete; or, while a record outside the show points
 * at it, the save's own refusal. The trash button names the show in full. The delete is one save
 * of its own, so it waits while the draft has unsaved changes. After the save the show list opens.
 */
export function ShowDelete({ showId, onClose }: { showId: number; onClose: () => void }) {
  const router = useRouter();
  const { evidence, unsaved, doc, pending: editorBusy } = useEditor();
  const [plan, setPlan] = useState<ShowDeletePlan | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const form = useAdminSave(deleteShowAction);
  const titleId = useId();
  const reasonId = useId();

  // Read the review again whenever the editor's stored show changes: a save of the draft turns
  // `unsaved` false, and the rows the delete takes are then not the ones the review listed.
  useEffect(() => {
    let live = true;
    void showDeletePlanAction({ showId }).then((result) => {
      if (!live) return;
      if (result.ok) {
        setPlan(result.data);
        setProblem(null);
      } else setProblem(result.error.message);
    });
    return () => {
      live = false;
    };
  }, [showId, unsaved, doc]);

  const remove = () => {
    if (!plan) return;
    const picked = evidenceOf(evidence);
    if ("error" in picked) return setProblem(picked.error);
    setProblem(null);
    form.clear();
    startSaving(async () => {
      // Read the review again just before the delete: if it changed, show the new list and stop.
      const fresh = await showDeletePlanAction({ showId });
      if (!fresh.ok) return setProblem(fresh.error.message);
      if (!sameDeleteReview(plan, fresh.data)) {
        setPlan(fresh.data);
        setProblem("What goes with the show changed while this panel was open. Read the new list, then delete again.");
        return;
      }
      const result = await deleteShowAction({ showId, rev: plan.rev, evidence: picked.evidence });
      if (result.ok && result.data.status === "saved") return router.push(deletedListHref(result.data.changesetId));
      form.report(result);
    });
  };

  const words = plan ? `Delete ${plan.name}` : "Delete this show";
  const blocked = !plan || plan.refusal !== null || unsaved;
  // The reason the button is off: the refusal or the unsaved message, as the row delete does.
  const reason = plan?.refusal ? "refusal" : unsaved ? "unsaved" : null;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-card border-2 border-danger bg-paper p-3">
      <h2 id={titleId} className="text-xl font-semibold">
        Delete this show
      </h2>
      {plan === null && problem === null ? <p role="status">Reading what goes with the show…</p> : null}
      {plan ? (
        <>
          {plan.refusal ? (
            <Message tone="error">
              <p id={reason === "refusal" ? reasonId : undefined}>{plan.refusal}</p>
            </Message>
          ) : (
            <p>{plan.goes.length > 0 ? `These go with it, in the same save: ${plan.goes.join(", ")}.` : "Nothing else goes with it."}</p>
          )}
          {plan.stays ? <p>{plan.stays}.</p> : null}
          {showAddressWords(plan.slug) ? <p>{showAddressWords(plan.slug)}</p> : null}
          {unsaved ? (
            <Message tone="info">
              <p id={reason === "unsaved" ? reasonId : undefined}>The draft has unsaved changes. Save or discard them first: the delete saves on its own.</p>
            </Message>
          ) : null}
          <p className="text-small">The evidence is {choiceWords(evidence)}. One Undo in the changes brings the show back with everything that went.</p>
        </>
      ) : null}
      <SaveProblems messages={[...(problem ? [problem] : []), ...form.messages]} conflicts={form.conflicts} />
      <p className="flex flex-wrap gap-2">
        <button type="button" disabled={blocked || saving || editorBusy} aria-busy={saving || undefined} aria-label={words} aria-describedby={reason ? reasonId : undefined} title={words} className={`${BUTTON_CLASS.danger} inline-flex items-center gap-2`} onClick={remove}>
          <TrashIcon />
          {saving ? "Deleting…" : words}
        </button>
        <Button type="button" variant="quiet" disabled={saving} onClick={onClose}>
          Keep the show
        </Button>
      </p>
    </section>
  );
}
