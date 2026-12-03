"use client";

import { useState } from "react";
import { saveAdminChangesAction } from "@/app/admin/save-action";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import type { WorkDraft, WorkEditData } from "@/lib/works/edit-types";
import { buildWorkEdits } from "@/lib/works/work-edits";
import { FieldsSection } from "./fields-section";
import { NamesSection } from "./names-section";
import { PageTextSection, NotesSection } from "./panel-text";
import { CitationsSection, LinksSection } from "./panel-links";
import { CreditsSection, SingersSection } from "./people-sections";
import { ReadOnlySection } from "./read-only-section";

function Form({ data, recent }: { data: WorkEditData; recent: RecentEvidence[] }) {
  // The draft lives in this browser only. When server drafts exist (G24), the draft is loaded and
  // stored here, and Save becomes "Review and save" on the server preview. Today Save runs the
  // shared save at once: the preview and the apply happen in one step.
  const [draft, setDraft] = useState<WorkDraft>(data.draft);
  const [evidence, setEvidence] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const [problems, setProblems] = useState<string[]>([]);
  const saver = useAdminSave(saveAdminChangesAction);
  const props = { draft, update: (change: (d: WorkDraft) => WorkDraft) => setDraft(change), data };

  function save() {
    const built = buildWorkEdits(data.id, data.rev, data.draft, draft);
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
      <FieldsSection {...props} />
      <NamesSection {...props} />
      <CreditsSection {...props} />
      <SingersSection {...props} />
      <PageTextSection {...props} />
      <NotesSection {...props} />
      <CitationsSection {...props} />
      <LinksSection {...props} />
      <ReadOnlySection data={data} />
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

/** The work editor. It starts over from the stored work after each save, so the form holds the new `rev` values. */
export function WorkEditor({ data, recent }: { data: WorkEditData; recent: RecentEvidence[] }) {
  return <Form key={JSON.stringify(data.draft) + data.rev} data={data} recent={recent} />;
}
