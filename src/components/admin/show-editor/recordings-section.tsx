"use client";

import { useId } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { CheckField, ListButton } from "@/components/admin/record-editor/controls";
import { Choices } from "@/components/admin/ui/choice-select";
import { Line } from "@/components/admin/ui/compact";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { COMPACT_INPUT_CLASS, ERROR_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import { addRecording, deleteRefusal, lengthValue, patchRecording, recordingLine, recordingWords, removeRecording, type DraftRecording } from "@/lib/shows/draft-recordings";
import { BUTTON, proposedClass, ProposedWord, useEditor, useNewPerson } from "./editor-context";
import { useShowEntryPanel } from "./entry-menu";
import { Card } from "@/components/admin/ui/record-shell";
import { countNote } from "@/lib/data/wording/record-groups";
import { idFromAddress, recordingIdFields, recordingIdValue, setRecordingId } from "@/lib/recordings/recording-ids";
import { withPanel } from "@/lib/shows/draft-panels";

/**
 * The recording's outside IDs that Details edit (HSA-553; `RECORDING_ID_FIELDS`): its rows of those
 * systems, in the same draft as the ⋯ panel's list. An empty field removes the ID. A whole video
 * address becomes its ID.
 */
function RecordingIds({ recording: r }: { recording: DraftRecording }) {
  const { doc, update, pending, linkSystems } = useEditor();
  const ids = useId();
  const name = recordingWords(r);
  const panel = doc.panels[r.key];
  // A draft kept before its outside IDs were edited holds none: the ⋯ panel lists them read-only then, and so do these fields.
  if (!panel?.externalIds) return null;
  const set = (linkSystemId: number, value: string) => update((d) => withPanel(d, r.key, (p, newKey) => setRecordingId(p, linkSystemId, value, () => newKey("external"))));
  /** A whole video address becomes its ID when the curator pastes it or leaves the field, never while typing. */
  const shorten = (field: { system: string; linkSystemId: number }, text: string): boolean => {
    const id = idFromAddress(field.system, text);
    if (id !== text) set(field.linkSystemId, id);
    return id !== text;
  };
  return recordingIdFields(linkSystems).map((field, at) => (
    <Line key={field.linkSystemId} label={field.label} htmlFor={`${ids}-id-${at}`}>
      <input
        id={`${ids}-id-${at}`}
        aria-label={`${field.label} of ${name}`}
        value={recordingIdValue(panel, field.linkSystemId)}
        disabled={pending}
        onChange={(e) => set(field.linkSystemId, e.target.value)}
        onPaste={(e) => {
          if (shorten(field, e.clipboardData.getData("text"))) e.preventDefault();
        }}
        onBlur={(e) => shorten(field, e.target.value)}
        className={`${COMPACT_INPUT_CLASS} w-0 min-w-24 flex-1`}
      />
    </Line>
  ));
}

/** The fields of one recording, opened in place under its line. */
function RecordingForm({ recording: r }: { recording: DraftRecording }) {
  const { doc, update, pending, recordingTypes } = useEditor();
  const newPerson = useNewPerson();
  const ids = useId();
  const name = recordingWords(r);
  const set = (patch: Parameters<typeof patchRecording>[2]) => update((d) => patchRecording(d, r.key, patch));
  const length = lengthValue(r.length);
  return (
    <div className="flex flex-col gap-2">
      <Choices
        label="Type"
        options={[["", "Not known"], ...recordingTypes.map((type) => [String(type.id), type.label] as const)]}
        value={r.recordingTypeId === null ? "" : String(r.recordingTypeId)}
        onChange={(value) => {
          const typeId = value === "" ? null : Number(value);
          set({ recordingTypeId: typeId, typeLabel: recordingTypes.find((t) => t.id === typeId)?.label ?? null });
        }}
      />
      <RecordPicker kind="person" label="Taper" value={r.taper} emptyText="No taper" onChange={(choice) => set({ taper: choice ? { id: choice.id, label: choice.label } : null })} onNew={(typed) => set({ taper: newPerson(typed) })} />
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
      {r.id !== null && doc.panels[r.key] ? <RecordingIds recording={r} /> : <p className={HINT_CLASS}>Save the recording first: its notes, mentions and outside IDs hang from a saved record.</p>}
    </div>
  );
}

/**
 * One recording on the one row pattern (HSA-512): its line (type · taper · length · in
 * circulation · featured), whose "Details" open its fields in place, one recording at a time. The
 * ⋯ opens its notes, mentions, outside IDs and changes, and deletes it.
 */
function RecordingRow({ recording: r, index, count }: { recording: DraftRecording; index: number; count: number }) {
  const { doc, update, marks, proposed, pending, linkSystems } = useEditor();
  const mark = marks.get(r.key);
  const offer = proposed.marks.get(r.key);
  const name = recordingWords(r);
  const panel = useShowEntryPanel(doc.panels[r.key] ? r : undefined, name, "Changes to this recording", (patch) => update((d) => patchRecording(d, r.key, patch)));
  // With no taper, the line names where the recording is: the systems of its outside IDs.
  const sources = (doc.panels[r.key]?.externalIds ?? []).filter((e) => !e.removed).map((e) => linkSystems.find((s) => s.id === e.linkSystemId)?.label ?? "");
  const line = (
    <span className="flex min-h-11 flex-wrap items-center gap-2">
      <span className={`font-semibold ${r.removed ? "line-through" : ""}`}>
        {recordingLine(r, sources.filter(Boolean))}
        <span className="sr-only"> ({name})</span>
      </span>
      <ProposedWord kind={offer} />
    </span>
  );
  if (r.removed) {
    return (
      <ListRow rowKey={r.key} name={name} index={index} count={count} change={mark}>
        {line}
        <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => removeRecording(d, r.key, false))}>
          Keep {name}
        </button>
      </ListRow>
    );
  }
  return (
    <ListRow
      rowKey={r.key}
      name={name}
      index={index}
      count={count}
      disabled={pending}
      change={mark}
      className={proposedClass(offer, mark)}
      details={<RecordingForm recording={r} />}
      panel={panel}
      onDelete={() => update((d) => removeRecording(d, r.key))}
      blocked={deleteRefusal(r)}
    >
      {line}
    </ListRow>
  );
}

/**
 * The show's recordings (HSA-360): one line each. "Details" opens a recording's fields in place,
 * one recording at a time, so the form's labels need not name it.
 * Every change goes into the draft; the review lists it and the save writes it.
 */
export function RecordingsSection() {
  const { doc, update, pending } = useEditor();
  const recordings = doc.recordings ?? [];
  return (
    <Card id="recordings" title="Recordings" kind="played" note={countNote(recordings.filter((r) => !r.removed).length, "recording")}>
      {recordings.length === 0 ? <p>No recordings.</p> : null}
      <RowList label="Recordings">
        {recordings.map((r, index) => (
          <RecordingRow key={r.key} recording={r} index={index} count={recordings.length} />
        ))}
      </RowList>
      <ListButton label="Add a recording" disabled={pending} onClick={() => update(addRecording)} />
    </Card>
  );
}
