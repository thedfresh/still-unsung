"use client";

import { useId, useState } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { CheckField } from "@/components/admin/record-editor/controls";
import { Choices } from "@/components/admin/ui/choice-select";
import { Line } from "@/components/admin/ui/compact";
import { IconAction } from "@/components/admin/ui/icon-action";
import { COMPACT_INPUT_CLASS, ERROR_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import { addRecording, deleteRefusal, lengthValue, nextRecordingKey, patchRecording, recordingLine, recordingWords, removeRecording, type DraftRecording } from "@/lib/shows/draft-recordings";
import { BUTTON, markClass, MarkWord, proposedClass, ProposedWord, SECTION_CARD, useEditor } from "./editor-context";
import { EntryMenu } from "./entry-menu";

/** The fields of one recording, opened in place under its line. */
function RecordingForm({ recording: r, id }: { recording: DraftRecording; id: string }) {
  const { doc, update, pending, recordingTypes } = useEditor();
  const ids = useId();
  const name = recordingWords(r);
  const set = (patch: Parameters<typeof patchRecording>[2]) => update((d) => patchRecording(d, r.key, patch));
  const length = lengthValue(r.length);
  const refusal = deleteRefusal(r);
  const reasonId = `${ids}-reason`;
  return (
    <div id={id} className="flex flex-col gap-2">
      <Choices
        label="Type"
        options={[["", "Not known"], ...recordingTypes.map((type) => [String(type.id), type.label] as const)]}
        value={r.recordingTypeId === null ? "" : String(r.recordingTypeId)}
        onChange={(value) => {
          const typeId = value === "" ? null : Number(value);
          set({ recordingTypeId: typeId, typeLabel: recordingTypes.find((t) => t.id === typeId)?.label ?? null });
        }}
      />
      <RecordPicker kind="person" label="Taper" value={r.taper} emptyText="No taper" compact onChange={(choice) => set({ taper: choice ? { id: choice.id, label: choice.label } : null })} />
      <Line label="Length (minutes)" htmlFor={`${ids}-length`}>
        <input id={`${ids}-length`} aria-label={`Length of ${name}, in minutes`} inputMode="numeric" value={r.length} disabled={pending} onChange={(e) => set({ length: e.target.value })} className={`${COMPACT_INPUT_CLASS} w-20`} />
      </Line>
      {length.ok ? null : <p className={ERROR_CLASS}>{length.error}</p>}
      <div className="flex flex-wrap gap-x-4">
        <CheckField compact label="In circulation" checked={r.inCirculation} disabled={pending} onChange={(inCirculation) => set({ inCirculation })} />
        <CheckField compact label="Featured" checked={r.featured} disabled={pending} onChange={(featured) => set({ featured })} />
        <CheckField compact label="Recommended" checked={r.recommended} disabled={pending} onChange={(recommended) => set({ recommended })} />
        <CheckField compact label="Show player" checked={r.showPlayer} disabled={pending} onChange={(showPlayer) => set({ showPlayer })} />
      </div>
      <Line label="Source" htmlFor={`${ids}-source`}>
        <input id={`${ids}-source`} aria-label={`Source of ${name}`} value={r.source} disabled={pending} onChange={(e) => set({ source: e.target.value })} className={`${COMPACT_INPUT_CLASS} w-0 min-w-24 flex-1`} />
      </Line>
      <Line label="Featured text" htmlFor={`${ids}-featured`}>
        <input id={`${ids}-featured`} aria-label={`Featured text of ${name}`} value={r.featuredText} disabled={pending} onChange={(e) => set({ featuredText: e.target.value })} className={`${COMPACT_INPUT_CLASS} w-0 min-w-24 flex-1`} />
      </Line>
      {/* A stored recording has a record panel, opened from its ⋯ menu: notes, mentions, outside IDs and changes. A new one gets it once saved. */}
      {r.id !== null && doc.panels[r.key] ? null : <p className={HINT_CLASS}>Save the recording first: its notes, mentions and outside IDs hang from a saved record.</p>}
      <span className="flex items-center gap-2">
        <IconAction icon="delete" words={`Delete ${name}`} disabled={pending || refusal !== null} reasonId={refusal ? reasonId : undefined} onClick={() => update((d) => removeRecording(d, r.key))} />
        <span aria-hidden="true" className="text-small">
          Delete recording
        </span>
      </span>
      {refusal ? (
        <p id={reasonId} className={HINT_CLASS}>
          {refusal}
        </p>
      ) : null}
    </div>
  );
}

/** One recording: its line, which opens its fields in place, like a setlist row. */
function RecordingRow({ recording: r, open, onToggle }: { recording: DraftRecording; open: boolean; onToggle: () => void }) {
  const { doc, update, marks, proposed, pending, linkSystems } = useEditor();
  const mark = marks.get(r.key);
  const offer = proposed.marks.get(r.key);
  const name = recordingWords(r);
  // With no taper, the line names where the recording is: the systems of its outside IDs.
  const sources = (doc.panels[r.key]?.externalIds ?? []).filter((e) => !e.removed).map((e) => linkSystems.find((s) => s.id === e.linkSystemId)?.label ?? "");
  const formId = `${r.key}-form`;
  return (
    <li className={`${SECTION_CARD} ${markClass(mark)} ${proposedClass(offer, mark)} flex flex-col gap-2`}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-expanded={open && !r.removed} aria-controls={open ? formId : undefined} disabled={r.removed} className="text-left font-semibold underline-offset-2 hover:underline disabled:no-underline" onClick={onToggle}>
          {recordingLine(r, sources.filter(Boolean))}
          <span className="sr-only"> ({name})</span>
        </button>
        <span className="ml-auto" />
        {doc.panels[r.key] ? (
          <EntryMenu entry={r} name={name} changesLabel="Changes to this recording" onPageChange={(patch) => update((d) => patchRecording(d, r.key, patch))} />
        ) : null}
      </div>
      <MarkWord kind={mark} />
      <ProposedWord kind={offer} />
      {r.removed ? (
        <button type="button" disabled={pending} className={`${BUTTON} self-start`} onClick={() => update((d) => removeRecording(d, r.key, false))}>
          Keep {name}
        </button>
      ) : open ? (
        <RecordingForm recording={r} id={formId} />
      ) : null}
    </li>
  );
}

/**
 * The show's recordings (HSA-360): one line each (type · taper · length · in circulation ·
 * featured). "+ Add a recording" and a click on a line open the recording's fields in place, one
 * recording at a time, so the form's labels need not name it.
 * Every change goes into the draft; the review lists it and the save writes it.
 */
export function RecordingsSection() {
  const { doc, update, pending } = useEditor();
  const [open, setOpen] = useState<string | null>(null);
  const recordings = doc.recordings ?? [];
  return (
    <section aria-labelledby="recordings" className="flex flex-col gap-3">
      <h2 id="recordings" className="text-xl font-semibold">
        Recordings
      </h2>
      {recordings.length === 0 ? (
        <p>No recordings.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {recordings.map((r) => (
            <RecordingRow key={r.key} recording={r} open={open === r.key} onToggle={() => setOpen(open === r.key ? null : r.key)} />
          ))}
        </ol>
      )}
      <button
        type="button"
        disabled={pending}
        className={`${BUTTON} self-start`}
        onClick={() => {
          setOpen(nextRecordingKey(doc));
          update(addRecording);
        }}
      >
        + Add a recording
      </button>
    </section>
  );
}
