"use client";

import { useState, type ReactNode } from "react";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { Section } from "@/components/admin/record-editor/controls";
import { RecordFrame, type RecordHead } from "@/components/admin/record-editor/record-frame";
import { Button } from "@/components/admin/ui/components";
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
 * a person, a band, a place and a source): the "+ New …" button, then the form with the fields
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
  startOpen = false,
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
  /** The form is open from the start: the record pane of "+ New" (HSA-435). */
  startOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  const [choice, setChoice] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const [formError, setFormError] = useState<string | null>(null);
  const headingId = `new-${word.replace(/\s+/g, "-")}`;

  if (!open) {
    return (
      <Button type="button" variant="primary" className="self-start" onClick={() => setOpen(true)}>
        + New {word}
      </Button>
    );
  }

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
          <Button type="button" variant="quiet" disabled={save.pending} onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </p>
      </form>
    </>
  );

  // In the record pane ("+ New"), the form is a card of the record frame, as an editor's sections are (HSA-449).
  if (startOpen) {
    const head: RecordHead = { kind: "New record", name: `New ${word}`, pills: [], type: "", noun: word, listPath: "", publicHref: null, sections: [] };
    return (
      <RecordFrame head={head} unsaved={false} locked={save.pending} notices={null}>
        <Section id={headingId} title={`New ${word}`}>
          {body}
        </Section>
      </RecordFrame>
    );
  }
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 id={headingId} className="text-xl font-semibold">
        New {word}
      </h2>
      {body}
    </section>
  );
}
