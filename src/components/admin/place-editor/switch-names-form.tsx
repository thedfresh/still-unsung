"use client";

import { useState, useSyncExternalStore } from "react";
import { switchShowNamesAction } from "@/app/admin/shows/switch-name-action";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { Button } from "@/components/admin/ui/components";
import { IconAction } from "@/components/admin/ui/icon-action";
import { useAdminSave } from "@/components/admin/use-admin-save";
import { SelectField } from "@/components/admin/record-editor/controls";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { SWITCH_FORM_ID } from "./switch-form-id";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";

const subscribeNever = () => () => {};


/**
 * Switch the shows ticked in the list to another name of their place (HSA-245). The ticks are
 * check boxes in the list (name `show`, form `switch-names`). The save is one change through the
 * shared save, so one undo reverses it. Each show keeps its place.
 */
export function SwitchNamesForm({ names, current, recent }: { names: Array<{ id: number; label: string }>; current: number | null; recent: RecentEvidence[] }) {
  const options = names.filter((n) => n.id !== current);
  const [target, setTarget] = useState(String(options[0]?.id ?? ""));
  const [choice, setChoice] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const form = useAdminSave(switchShowNamesAction);
  // Before the page is live, a click would submit the form as a plain request and reload the page
  // with the ticks lost. The button stays disabled until the page is live.
  const live = useSyncExternalStore(subscribeNever, () => true, () => false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const showIds = new FormData(event.currentTarget).getAll("show").map(Number);
    if (showIds.length === 0) return setFormError("Tick at least one show.");
    if (target === "") return setFormError("Pick the name to switch to.");
    const evidence = evidenceOf(choice);
    if ("error" in evidence) return setFormError(evidence.error);
    setFormError(null);
    setDone(null);
    form.save({ showIds, placeNameId: Number(target), evidence: evidence.evidence }, () => setDone(`Switched ${showIds.length} ${showIds.length === 1 ? "show" : "shows"}. The change is on the Changes page, with an Undo.`));
  }

  function tickAll(on: boolean) {
    for (const box of document.querySelectorAll<HTMLInputElement>(`input[name="show"][form="${SWITCH_FORM_ID}"]`)) box.checked = on;
  }

  if (options.length === 0) return <p>This place has no other name to switch to.</p>;
  return (
    <section aria-labelledby="switch-names-title" className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 id="switch-names-title" className="text-xl font-semibold">
        Switch ticked shows to another name
      </h2>
      <p className="text-small">Tick shows in the list. They keep their place and take the name you pick. One save is one change, with an Undo.</p>
      <form id={SWITCH_FORM_ID} onSubmit={submit} className="flex flex-col gap-3">
        <SelectField label="Switch to the name" value={target} onChange={setTarget} options={options.map((n) => [String(n.id), n.label])} />
        <p className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="quiet" onClick={() => tickAll(true)}>
            Tick every show on this page
          </Button>
          <IconAction icon="remove" words="Clear the ticks" onClick={() => tickAll(false)} />
        </p>
        <EvidencePicker value={choice} onChange={setChoice} recent={recent} />
        <SaveProblems messages={[...(formError ? [formError] : []), ...form.messages]} conflicts={form.conflicts} />
        {done ? <p role="status">{done}</p> : null}
        <Button type="submit" variant="save" busy={form.pending} disabled={!live}>
          {form.pending ? "Saving…" : "Switch the ticked shows"}
        </Button>
      </form>
    </section>
  );
}
