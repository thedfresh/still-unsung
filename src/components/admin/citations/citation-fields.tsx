"use client";

import { useEffect, useId, useState } from "react";
import { RecordingPicker } from "@/components/admin/recording-picker";
import { RecordPicker } from "@/components/admin/record-picker";
import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from "@/components/admin/ui/styles";
import { citedByLabel, citedOnProblem, lastUsedSources, supportIds, type CitationValues, type CitedBy } from "@/lib/citations/cite";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";

/** A record to pick, by its ID and its words. */
export interface Choice {
  id: number;
  label: string;
}

export type Kind = "source" | "recording" | "contributor";

/** The unsaved entries of an add form: what it holds, and which support it offers. */
export interface KeptEntries {
  values: CitationValues;
  kind: Kind;
}

const KINDS: Array<[Kind, string]> = [
  ["source", "Source"],
  ["recording", "Recording"],
  ["contributor", "Contributor only"],
];

const kindOf = (by: CitedBy): Kind => (by.sourceId ? "source" : by.recordingId ? "recording" : by.contributorId ? "contributor" : "source");

/** The show's recordings, to pick the one that supports the citation. */
function RecordingSelect({ choices, value, onChange }: { choices: readonly Choice[]; value: number | null; onChange: (id: number | null) => void }) {
  if (choices.length === 0) return <p className={HINT_CLASS}>This show has no recordings yet. Cite a source or a contributor.</p>;
  return (
    <label className={FIELD_CLASS}>
      Recording of this show
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} className={INPUT_CLASS}>
        <option value="">Pick a recording</option>
        {choices.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * The fields of one citation: what supports it (Source · Recording · Contributor only), then
 * place, cited on, contributor, the private excerpt and how strong it is. `done` names the button
 * that adds or saves it. `offShow`: the record is not a show, so a recording is found by the date
 * of its show (HSA-454).
 */
export function CitationFields({ what, start, recent, recordings, offShow = false, pending, done, onDone, onCancel, onReset, kept, onKeep, makeSource, makePerson }: { what: string; offShow?: boolean; start: CitationValues; recent: readonly RecentEvidence[]; recordings: readonly Choice[]; pending: boolean; done: string; onDone: (values: CitationValues) => void; onCancel?: () => void; onReset?: () => void; kept?: KeptEntries | null; onKeep?: (entries: KeptEntries | null) => void; makeSource?: (title: string) => { id: number; label: string }; makePerson?: (name: string) => { id: number; label: string } }) {
  const id = useId();
  const by = start.by;
  const [kind, setKind] = useState<Kind>(kept?.kind ?? kindOf(by));
  const [source, setSource] = useState<{ id: number; label: string | null } | null>(by.sourceId ? { id: by.sourceId, label: by.sourceTitle ?? null } : null);
  const [recordingId, setRecordingId] = useState<number | null>(by.recordingId);
  const [recordingLabel, setRecordingLabel] = useState<string | null>(null);
  const [contributor, setContributor] = useState<{ id: number; label: string | null } | null>(by.contributorId ? { id: by.contributorId, label: by.contributorName ?? null } : null);
  const [place, setPlace] = useState(start.place);
  const [citedOn, setCitedOn] = useState(start.citedOn);
  const [excerpt, setExcerpt] = useState(start.excerpt);
  const [note, setNote] = useState(start.note);
  const used = lastUsedSources(recent).filter((s) => s.id !== source?.id);
  const ids = supportIds(kind, by, { sourceId: source?.id ?? null, recordingId, contributorId: contributor?.id ?? null });
  const complete = kind === "source" ? ids.sourceId !== null : kind === "recording" ? ids.recordingId !== null : ids.contributorId !== null;
  // The support the form started with keeps its words; a new one is worded from what is picked.
  const sameSupport = ids.sourceId === by.sourceId && ids.recordingId === by.recordingId && ids.contributorId === by.contributorId;
  const worded = citedByLabel({ ...ids, source: source?.label, contributor: contributor?.label });
  // A recording found by its show's date is worded by that date, not by its ID alone.
  const label = sameSupport && by.label ? by.label : ids.recordingId !== null && recordingLabel ? worded.replace(`recording #${ids.recordingId}`, recordingLabel) : worded;
  const dateProblem = citedOnProblem(citedOn);
  const recordingChoices = recordingId !== null && !recordings.some((r) => r.id === recordingId) ? [...recordings, { id: recordingId, label: `recording #${recordingId}` }] : recordings;
  const pickerValue = (pick: { id: number; label: string | null } | null, word: string) => (pick ? { id: pick.id, label: pick.label ?? `${word} #${pick.id}` } : null);
  const dirty = !!kept || !sameSupport || place !== start.place || citedOn !== start.citedOn || excerpt !== start.excerpt || note !== start.note;
  // Escape never changes the fields: it closes the open list, then the modal. Only Cancel discards.
  // The add form's unsaved entries are handed up, so a modal that closes keeps them for its next opening.
  const entries: KeptEntries = { values: { by: { ...ids, label, sourceTitle: ids.sourceId ? (source?.label ?? null) : null, contributorName: contributor?.label ?? null }, place, citedOn, excerpt, note }, kind };
  useEffect(() => {
    onKeep?.(dirty ? entries : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `entries` is rebuilt each render from the fields below.
  }, [dirty, kind, source, recordingId, contributor, place, citedOn, excerpt, note]);
  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className={LABEL_CLASS}>Supported by</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {KINDS.map(([value, words]) => (
            <label key={value} className={CHOICE_CLASS}>
              <input type="radio" name={`${id}-kind`} className={CHOICE_INPUT_CLASS} checked={kind === value} onChange={() => setKind(value)} />
              {words}
            </label>
          ))}
        </div>
        {kind === "source" ? (
          <>
            {used.length > 0 ? (
              <div role="group" aria-label="Sources last used" className="flex flex-wrap items-center gap-2">
                <span className={HINT_CLASS}>Last used:</span>
                {used.map((s) => (
                  <button key={s.id} type="button" className={BUTTON_CLASS.quiet} aria-label={`Use the source last used: ${s.label}`} onClick={() => setSource(s)}>
                    {s.label}
                  </button>
                ))}
              </div>
            ) : null}
            <RecordPicker
              kind="source"
              label="Source"
              value={pickerValue(source, "source")}
              emptyText="No source picked yet"
              onChange={(choice) => setSource(choice ? { id: choice.id, label: choice.label } : null)}
              onNew={makeSource ? (title) => setSource(makeSource(title)) : undefined}
            />
          </>
        ) : null}
        {kind === "recording" && offShow ? (
          <RecordingPicker
            value={recordingId === null ? null : { id: recordingId, label: recordingLabel ?? `recording #${recordingId}` }}
            onChange={(choice) => {
              setRecordingId(choice?.id ?? null);
              setRecordingLabel(choice?.label ?? null);
            }}
          />
        ) : null}
        {kind === "recording" && !offShow ? <RecordingSelect choices={recordingChoices} value={recordingId} onChange={setRecordingId} /> : null}
        {/* A secondhand report (item 132): the source, and the person who relayed it. */}
        <RecordPicker
          kind="person"
          label={kind === "contributor" ? "Contributor" : kind === "recording" ? "Listened by (optional)" : "Relayed by (optional)"}
          noun={kind === "contributor" ? undefined : kind === "recording" ? "person who listened" : "person who relayed it"}
          value={pickerValue(contributor, "contributor")}
          emptyText={kind === "contributor" ? "No contributor picked yet" : kind === "recording" ? "Nobody named" : "Nobody relayed it"}
          onChange={(choice) => setContributor(choice ? { id: choice.id, label: choice.label } : null)}
          onNew={makePerson ? (name) => setContributor(makePerson(name)) : undefined}
        />
      </fieldset>
      <label className={FIELD_CLASS}>
        Where in it: page, track or time (optional)
        <input value={place} onChange={(e) => setPlace(e.target.value)} className={INPUT_CLASS} />
      </label>
      <label className={FIELD_CLASS}>
        Cited on (optional)
        <input type="date" value={citedOn} onChange={(e) => setCitedOn(e.target.value)} aria-invalid={dateProblem !== null || undefined} className={INPUT_CLASS} />
        {dateProblem ? <span className={HINT_CLASS}>{dateProblem}</span> : null}
      </label>
      <label className={FIELD_CLASS}>
        Excerpt, private: the sentence as written (optional)
        <textarea value={excerpt} rows={2} onChange={(e) => setExcerpt(e.target.value)} className={INPUT_CLASS} />
      </label>
      <label className={FIELD_CLASS}>
        How strong is it? A note (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} className={INPUT_CLASS} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || !complete || dateProblem !== null}
          className={BUTTON_CLASS.primary}
          onClick={() => onDone(entries.values)}
        >
          {done} {what}
        </button>
        {onCancel ? (
          <button type="button" className={BUTTON_CLASS.secondary} onClick={onCancel}>
            Cancel the edit of the citation of {what}
          </button>
        ) : onReset ? (
          <button type="button" className={BUTTON_CLASS.secondary} onClick={onReset}>
            Cancel the new citation of {what}
          </button>
        ) : null}
      </div>
    </div>
  );
}
