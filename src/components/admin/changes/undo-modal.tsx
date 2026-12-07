"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { undoInPlaceAction } from "@/app/admin/(frame)/changes/undo-action";
import { undoRefusals } from "@/components/admin/undo-refusals";
import { Modal } from "@/components/admin/ui/modal";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { TextLink } from "@/components/admin/ui/components";
import { UndoRefusal } from "@/components/admin/undo-refusal";

/**
 * Undo of one applied change, in the shared modal (HSA-438). The button asks the one undo
 * function for a trial run first: a refusal shows in the modal in plain words. Otherwise the modal
 * asks to confirm. The undo is a change of its own, so the log then opens it.
 */
export function UndoModal({ id }: { id: number }) {
  const router = useRouter();
  const [step, setStep] = useState<"closed" | "checking" | "confirm" | "busy">("closed");
  const [refused, setRefused] = useState<string[] | null>(null);

  async function open() {
    setRefused(null);
    setStep("checking");
    try {
      setRefused(await undoRefusals(id));
    } catch {
      // A failed check must not leave the modal at "checking": show it, and offer Close.
      setRefused(["The check of the undo failed. Try again, or open the undo page."]);
    }
    setStep("confirm");
  }

  async function confirm() {
    setStep("busy");
    const result = await undoInPlaceAction({ changesetId: id });
    if (result.ok && result.data.status === "undone") {
      setStep("closed");
      router.push(`/admin/changes?change=${result.data.changesetId}`);
      router.refresh();
      return;
    }
    setRefused(result.ok && result.data.status === "refused" ? result.data.messages : [result.ok ? "Nothing was undone." : result.error.message]);
    setStep("confirm");
  }

  return (
    <>
      <button type="button" className={BUTTON_CLASS.danger} disabled={step === "checking"} onClick={open}>
        Undo<span className="sr-only"> change {id}</span>
      </button>
      {step === "confirm" || step === "busy" ? (
        <Modal title={`Undo change ${id}`} busy={step === "busy"} onClose={() => setStep("closed")}>
          {refused ? (
            <UndoRefusal title="This change cannot be undone now:" messages={refused} />
          ) : (
            <p>The undo reverses the whole change. It is a change of its own, and you can undo it too.</p>
          )}
          <p>
            <TextLink href={`/admin/changes/${id}/undo`}>Read what the undo changes</TextLink>
          </p>
          <div className="flex flex-wrap gap-2">
            {refused ? null : (
              <button type="button" data-autofocus className={BUTTON_CLASS.danger} disabled={step === "busy"} onClick={confirm}>
                Confirm undo of change {id}
              </button>
            )}
            <button type="button" className={BUTTON_CLASS.secondary} disabled={step === "busy"} onClick={() => setStep("closed")}>
              {refused ? "Close" : "Cancel"}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
