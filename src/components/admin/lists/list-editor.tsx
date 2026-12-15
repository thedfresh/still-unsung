"use client";

import { useState } from "react";
import { saveAdminChangesAction } from "@/app/admin/save-action";
import { ListFields } from "@/components/admin/lists/list-fields";
import { ListRowView } from "@/components/admin/lists/list-row";
import { EvidenceOnlyBar, SAVE_BAR_ROOM } from "@/components/admin/save-bar";
import { SaveProblems } from "@/components/admin/save-problems";
import { Button } from "@/components/admin/ui/components";
import { RowList } from "@/components/admin/ui/list-row";
import { CancelClose } from "@/components/admin/ui/cancel-close";
import { ListButton } from "@/components/admin/record-editor/controls";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ListRow } from "@/lib/data/lists";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import type { ListConfig } from "@/lib/lists/config";
import { blankValues, checkValues, createEdit, moveEdits } from "@/lib/lists/edits";

interface Props {
  config: ListConfig;
  rows: ListRow[];
  recent: RecentEvidence[];
}

/**
 * One list page: the values in order, "+ Add a …" at the end that opens a form for a new one, and
 * one evidence choice for every change made here. Every change is one save through the shared admin save.
 */
export function ListEditor({ config, rows, recent }: Props) {
  const [choice, setChoice] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const [formError, setFormError] = useState<string | null>(null);
  const [draft, setDraft] = useState(() => blankValues(config));
  /** True while the form for a new value is open: "+ Add a …" at the end of the list opens it. */
  const [adding, setAdding] = useState(false);
  const form = useAdminSave(saveAdminChangesAction);

  /** Send edits to the shared save with the chosen evidence. */
  function send(edits: object[], done?: () => void) {
    const picked = evidenceOf(choice);
    if ("error" in picked) return setFormError(picked.error);
    setFormError(null);
    form.save({ edits, evidence: picked.evidence }, done);
  }

  /** Move a value to an index: the move saves at once. A save that runs takes no second move. */
  function move(id: number, to: number) {
    if (form.pending) return;
    const edits = moveEdits(config, rows, id, to);
    if (edits.length > 0) send(edits);
  }

  function add(event: React.FormEvent) {
    event.preventDefault();
    const problem = checkValues(config, draft);
    if (problem) return setFormError(problem);
    const next = rows.reduce((max, row) => Math.max(max, row.position), 0) + 1;
    send([createEdit(config, draft, next)], () => {
      setDraft(blankValues(config));
      setAdding(false);
    });
  }

  const problems = [...(formError ? [formError] : []), ...form.messages];
  return (
    // Bottom room, so the save bar never hides the last control.
    <div className={`flex flex-col gap-6 ${SAVE_BAR_ROOM}`}>
      <EvidenceOnlyBar
        choice={choice}
        onChoice={setChoice}
        recent={recent}
        covers="for every change on this list"
        note="Each change on this list names its evidence. The choice stays until you change it."
        legend="Evidence for every change on this list"
      />
      <SaveProblems messages={problems} conflicts={form.conflicts} />
      <section aria-labelledby="values" className="flex flex-col gap-3">
        <h2 id="values" className="text-xl font-semibold">
          Values
        </h2>
        {rows.length === 0 ? (
          <p>This list has no values yet.</p>
        ) : (
          <RowList label="Values" onReorder={(from, to) => move(rows[from].id, to)}>
            {rows.map((row, index) => (
              <ListRowView
                key={`${row.id}-${row.rev}`}
                config={config}
                row={row}
                index={index}
                count={rows.length}
                busy={form.pending}
                send={(edit, done) => send([edit], done)}
                move={(to) => move(row.id, to)}
                fail={setFormError}
              />
            ))}
          </RowList>
        )}
        {adding ? (
          <form onSubmit={add} aria-label={`Add a ${config.label}`} className="flex flex-col gap-3 border-t border-line pt-3">
            <ListFields config={config} values={draft} onChange={setDraft} idPrefix="add" />
            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="save" busy={form.pending} disabled={!form.ready}>
                {form.pending ? "Saving…" : `Add ${config.label}`}
              </Button>
              <CancelClose closeWords={`Close Add a ${config.label} without adding`} disabled={form.pending} onCancel={() => setAdding(false)} />
            </div>
          </form>
        ) : (
          <ListButton label={`Add a ${config.label}`} disabled={form.pending} onClick={() => setAdding(true)} />
        )}
      </section>
    </div>
  );
}
