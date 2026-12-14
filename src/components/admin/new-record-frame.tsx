"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { Button } from "@/components/admin/ui/components";
import { RecordHeader } from "@/components/admin/ui/record-header";
import { Card } from "@/components/admin/ui/record-shell";
import type { RecentEvidence, SaveConflict } from "@/lib/data/changes/admin-save";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import type { Evidence } from "@/lib/validation/content";

/** What the form says about a new record's public mark: the default every new record takes. */
const visibilityHint = (word: string): string =>
  NEW_RECORD_PANEL_FIELDS.publicMark
    ? `The new ${word} starts public, as every new record does. To keep it hidden, clear Public in its editor.`
    : `The new ${word} starts not public, as every new record does. Tick Public in its editor when it is ready.`;

/**
 * The frame of every "New …" form on an admin list page (HSA-347 for a show, HSA-401 for a song,
 * a person, a band, a place and a source), open in the record pane as one card of the record frame
 * (HSA-435, HSA-449): the form with the fields
 * the kind needs, one evidence choice, the save's problems, Save and Cancel. The caller checks
 * its own fields (`check`) and starts the save (`send`); a good save opens the new record's editor.
 */
export function NewRecordFrame({
  word,
  intro,
  recent,
  save,
  check,
  send,
  listPath,
  children,
}: {
  /** The kind in words: "show", "song", "person". */
  word: string;
  /** What the form asks for and what happens after the save. The visibility hint follows it. */
  intro: string;
  recent: RecentEvidence[];
  save: { pending: boolean; messages: string[]; conflicts: SaveConflict[] };
  /** What is wrong with the fields, in words for the form, or null. */
  check: () => string | null;
  send: (evidence: Evidence) => void;
  /** The list page; Cancel goes back to it. */
  listPath: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const [formError, setFormError] = useState<string | null>(null);
  const headingId = `new-${word.replace(/\s+/g, "-")}`;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const problem = check();
    if (problem) return setFormError(problem);
    const evidence = evidenceOf(choice);
    if ("error" in evidence) return setFormError(evidence.error);
    setFormError(null);
    send(evidence.evidence);
  }

  const problems = [...(formError ? [formError] : []), ...save.messages];
  const body = (
    <>
      <p className="text-small">
        {intro} {visibilityHint(word)}
      </p>
      <form onSubmit={submit} aria-labelledby={headingId} className="flex flex-col gap-3">
        {children}
        <EvidencePicker value={choice} onChange={setChoice} recent={recent} />
        <SaveProblems messages={problems} conflicts={save.conflicts} />
        <p className="flex flex-wrap gap-2">
          <Button type="submit" variant="save" busy={save.pending}>
            {save.pending ? "Saving…" : `Save the new ${word}`}
          </Button>
          <Button type="button" variant="quiet" disabled={save.pending} onClick={() => router.push(listPath)}>
            Cancel
          </Button>
        </p>
      </form>
    </>
  );

  // The form is one open card under the record header (HSA-527): a new record has no list and no saved facts yet.
  return (
    <div className="flex min-h-full flex-col">
      <RecordHeader sticky kind="New record" name={`New ${word}`} editing={false} />
      <div className="flex max-w-3xl flex-col gap-4 px-4 py-4 sm:px-6">
        <fieldset disabled={save.pending} className="m-0 min-w-0 border-0 p-0">
          <Card id={headingId} title={`New ${word}`}>
            {body}
          </Card>
        </fieldset>
      </div>
    </div>
  );
}
