"use client";

import { useState, type ReactNode } from "react";
import { saveAdminChangesAction } from "@/app/admin/save-action";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import type { BuiltEdits } from "@/lib/records/edit-values";

/**
 * The frame of every record editor's form: the sections (children), the evidence, the messages and
 * the Save button. `build` gives the edits of the draft the editor holds. The draft lives in this
 * browser only. When server drafts exist (G24), the draft is loaded and stored by the editor, and
 * Save becomes "Review and save" on the server preview. Today Save runs the shared save at once:
 * the preview and the apply happen in one step.
 */
export function EditorForm({ build, recent, children }: { build: () => BuiltEdits; recent: RecentEvidence[]; children: ReactNode }) {
  const [evidence, setEvidence] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const [problems, setProblems] = useState<string[]>([]);
  const saver = useAdminSave(saveAdminChangesAction);

  function save() {
    const built = build();
    const proof = evidenceOf(evidence);
    const found = [...built.problems, ...("error" in proof ? [proof.error] : [])];
    setProblems(found);
    if (found.length > 0) return;
    if (built.edits.length === 0) {
      setProblems(["Nothing changed."]);
      return;
    }
    saver.save({ edits: built.edits, evidence: "evidence" in proof ? proof.evidence : undefined });
  }

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {children}
      <div className="sticky bottom-0 z-10 flex flex-col gap-2 bg-paper p-2 text-ink">
        <EvidencePicker value={evidence} onChange={setEvidence} recent={recent} />
        {problems.length > 0 ? (
          <Message tone="error">
            {problems.map((message) => (
              <p key={message}>{message}</p>
            ))}
          </Message>
        ) : null}
        <SaveProblems messages={saver.messages} conflicts={saver.conflicts} />
        <button type="submit" disabled={saver.pending} aria-busy={saver.pending || undefined} className={`${BUTTON_CLASS.save} self-start`}>
          {saver.pending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
