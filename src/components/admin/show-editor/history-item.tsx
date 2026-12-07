"use client";

import { useState } from "react";
import { checkUndoAction, undoInPlaceAction } from "@/app/admin/(frame)/changes/undo-action";
import { TextLink } from "@/components/admin/ui/components";
import { UndoRefusal } from "@/components/admin/undo-refusal";
import { BUTTON_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import { authorWords } from "@/lib/data/wording/authors";
import type { HistoryEntry } from "@/lib/data/shows/edit-history";

interface Props {
  entry: HistoryEntry;
  /** True while the draft has unsaved changes: Undo waits, as a stale draft could write the undone value back. */
  unsaved: boolean;
  /** Called with the undo's own change number once the undo is saved. */
  onUndone: (undoId: number, changesetId: number) => void;
}

/**
 * One saved change in the History tab (HSA-357): when, who, its summary, and Undo. Undo runs the
 * one undo function: a trial run first, so a refusal shows here in plain words; then a confirm
 * step in place; then the undo, which is a change of its own.
 */
export function HistoryItem({ entry, unsaved, onUndone }: Props) {
  const id = entry.changesetId;
  const [step, setStep] = useState<"idle" | "busy" | "confirm">("idle");
  const [refused, setRefused] = useState<string[] | null>(null);
  async function ask() {
    setStep("busy");
    setRefused(null);
    const result = await checkUndoAction({ changesetId: id });
    const messages = result.ok ? result.data : [result.error.message];
    setRefused(messages.length > 0 ? messages : null);
    setStep(messages.length > 0 ? "idle" : "confirm");
  }
  async function confirm() {
    setStep("busy");
    const result = await undoInPlaceAction({ changesetId: id });
    setStep("idle");
    if (result.ok && result.data.status === "undone") return onUndone(result.data.changesetId, id);
    setRefused(result.ok && result.data.status === "refused" ? result.data.messages : [result.ok ? "Nothing was undone." : result.error.message]);
  }
  return (
    <li className="flex flex-col gap-1 border-b border-line pb-2">
      <p className="text-small text-muted">
        {entry.when} · by {authorWords(entry.author, entry.email)} · <TextLink href={`/admin/changes#change-${id}`}>Change {id}</TextLink>
      </p>
      <p>{entry.summary}</p>
      {entry.undoneBy !== null ? <p className={HINT_CLASS}>Undone by change {entry.undoneBy}.</p> : !entry.applied ? <p className={HINT_CLASS}>Undone.</p> : null}
      {entry.applied ? (
        <div className="flex flex-wrap items-center gap-2">
          {step === "confirm" ? (
            <>
              <button type="button" className={BUTTON_CLASS.danger} onClick={confirm}>
                Confirm undo of change {id}
              </button>
              <button type="button" className={BUTTON_CLASS.quiet} onClick={() => setStep("idle")}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" disabled={step === "busy" || unsaved} aria-describedby={unsaved ? `history-wait-${id}` : undefined} className={BUTTON_CLASS.secondary} onClick={ask}>
              Undo change {id}
            </button>
          )}
          {unsaved && step !== "confirm" ? (
            <span id={`history-wait-${id}`} className={HINT_CLASS}>
              Save or discard your changes first.
            </span>
          ) : null}
        </div>
      ) : null}
      {refused ? <UndoRefusal title={`Change ${id} cannot be undone now:`} messages={refused} /> : null}
    </li>
  );
}
