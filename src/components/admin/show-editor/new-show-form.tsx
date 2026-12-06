"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createShowAction } from "@/app/admin/shows/new-show-action";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { RecordPicker } from "@/components/admin/record-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { Button } from "@/components/admin/ui/components";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import { NEW_RECORD_ID, typedName } from "@/lib/records/new-records";
import { BLANK_NEW_SHOW, readNewShow, type NewShowFields, type PickedRecord } from "@/lib/shows/new-show";
import { DateFields } from "./show-time-fields";

/** What the form says about the new show's public mark: the default every new record takes. */
const VISIBILITY_HINT = NEW_RECORD_PANEL_FIELDS.publicMark
  ? "The new show starts public, as every new record does. To keep it hidden, clear Public in its editor."
  : "The new show starts not public, as every new record does. Tick Public in its editor when it is ready.";

/**
 * "+ New show" on the admin show list (HSA-347): the least a show needs, the date as known and
 * the place or the band as known. The show editor's date box and its place and band pickers, one
 * evidence choice, and one save through the shared save. A good save opens the new show's editor.
 */
export function NewShowForm({ recent }: { recent: RecentEvidence[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<NewShowFields>(BLANK_NEW_SHOW);
  const [choice, setChoice] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useAdminSave(createShowAction);
  const set = (patch: Partial<NewShowFields>) => setFields((f) => ({ ...f, ...patch }));
  /** A picked record, or the new one the save makes with the typed name (HSA-335). */
  const picked = (choice: { id: number; label: string } | null): PickedRecord | null => (choice ? { id: choice.id, label: choice.label } : null);
  const made = (text: string): PickedRecord => ({ id: NEW_RECORD_ID, label: typedName(text) });

  if (!open) {
    return (
      <Button type="button" variant="primary" className="self-start" onClick={() => setOpen(true)}>
        + New show
      </Button>
    );
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const read = readNewShow(fields);
    if (!read.ok) return setFormError(read.error);
    const evidence = evidenceOf(choice);
    if ("error" in evidence) return setFormError(evidence.error);
    setFormError(null);
    form.save({ ...fields, evidence: evidence.evidence }, (saved) => router.push(`/admin/shows/${saved.showId}`));
  }

  const problems = [...(formError ? [formError] : []), ...form.messages];
  return (
    <section aria-labelledby="new-show" className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 id="new-show" className="text-xl font-semibold">
        New show
      </h2>
      <p className="text-small">Give the date as known, and the place or the band as known. Add the rest in the show&rsquo;s editor, which opens after the save. If a show on the same full date has no time, the save numbers the shows of that day (1, 2, …), that show too. {VISIBILITY_HINT}</p>
      <form onSubmit={submit} aria-labelledby="new-show" className="flex flex-col gap-3">
        <DateFields draft={fields} set={set} />
        <RecordPicker
          kind="place"
          label="Place"
          value={fields.place}
          emptyText="No place"
          compact
          onChange={(choice) => set({ place: picked(choice) })}
          onNew={(text) => set({ place: made(text) })}
        />
        <RecordPicker
          kind="band"
          label="Band"
          value={fields.band}
          emptyText="No band"
          compact
          onChange={(choice) => set({ band: picked(choice) })}
          onNew={(text) => set({ band: made(text) })}
        />
        <EvidencePicker value={choice} onChange={setChoice} recent={recent} />
        <SaveProblems messages={problems} conflicts={form.conflicts} />
        <p className="flex flex-wrap gap-2">
          <Button type="submit" variant="save" busy={form.pending}>
            {form.pending ? "Saving…" : "Save the new show"}
          </Button>
          <Button type="button" variant="quiet" disabled={form.pending} onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </p>
      </form>
    </section>
  );
}
