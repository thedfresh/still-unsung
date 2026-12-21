"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { RecordingPicker } from "@/components/admin/recording-picker";
import { RecordPicker } from "@/components/admin/record-picker";
import { Card } from "@/components/admin/ui/record-shell";
import { BUTTON_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS, SUPPORT_CHIP_CLASS } from "@/components/admin/ui/styles";
import { citedByLabel, citedOnProblem, lastUsedSources, supportIds, type CitationValues, type CitedBy } from "@/lib/citations/cite";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { useSourceInHand } from "./source-in-hand";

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

/** The three supports, in plain words (HSA-539). */
const KINDS: Array<[Kind, string]> = [
  ["source", "A source"],
  ["recording", "A recording"],
  ["contributor", "Someone told us"],
];

const kindOf = (by: CitedBy): Kind => (by.sourceId ? "source" : by.recordingId ? "recording" : by.contributorId ? "contributor" : "source");

/** The show's recordings, to pick the one that supports the citation. */
function RecordingSelect({ choices, value, onChange }: { choices: readonly Choice[]; value: number | null; onChange: (id: number | null) => void }) {
  if (choices.length === 0) return <p className={HINT_CLASS}>This show has no recordings yet. Cite a source, or someone who told us.</p>;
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

/** The three supports as chips: radio buttons, so the keyboard moves among them as one choice. Chips wrap. */
function KindChips({ name, kind, onChange }: { name: string; kind: Kind; onChange: (kind: Kind) => void }) {
  return (
    <div role="radiogroup" aria-label="Supported by" className="flex flex-wrap gap-2">
      {KINDS.map(([value, words]) => (
        <label key={value} className={SUPPORT_CHIP_CLASS}>
          <input type="radio" name={name} className="sr-only" checked={kind === value} onChange={() => onChange(value)} />
          {words}
        </label>
      ))}
    </div>
  );
}

interface Details {
  place: string;
  citedOn: string;
  excerpt: string;
  note: string;
}

/** The "Details, all optional" card: where in it, how strong, the date it was cited, the words as written. */
function DetailsCard({ details, set, dateProblem }: { details: Details; set: (patch: Partial<Details>) => void; dateProblem: string | null }) {
  const id = useId();
  return (
    <Card id={id} title="Details, all optional" kind="notes">
      <div className="grid min-w-0 grid-cols-1 gap-3 @lg:grid-cols-2">
        <label className={FIELD_CLASS}>
          Where in it: page, track, time or link
          <input value={details.place} onChange={(e) => set({ place: e.target.value })} className={INPUT_CLASS} />
        </label>
        <label className={FIELD_CLASS}>
          How strong is it?
          <input value={details.note} placeholder="for example: poster, not a ticket" onChange={(e) => set({ note: e.target.value })} className={INPUT_CLASS} />
        </label>
        <label className={FIELD_CLASS}>
          Cited on
          <input type="date" value={details.citedOn} onChange={(e) => set({ citedOn: e.target.value })} aria-invalid={dateProblem !== null || undefined} className={INPUT_CLASS} />
          {dateProblem ? <span className={HINT_CLASS}>{dateProblem}</span> : null}
        </label>
        <label className={`${FIELD_CLASS} @lg:col-span-2`}>
          The words as written, private
          <textarea value={details.excerpt} rows={2} onChange={(e) => set({ excerpt: e.target.value })} className={INPUT_CLASS} />
        </label>
      </div>
    </Card>
  );
}

/**
 * The buttons that add or save the citation, and Cancel. With a `note`, they are the form's foot:
 * it stays at the panel's lower edge while the cards scroll (HSA-539).
 */
function Actions({ note, name, words, disabled, onDone, cancel }: { note?: string; name: string; words: string; disabled: boolean; onDone: () => void; cancel: { name: string; onClick: () => void } | null }) {
  const foot = note !== undefined;
  return (
    <div data-cite-foot={foot || undefined} className={foot ? "sticky bottom-0 z-10 -mx-5 mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-hairline bg-editing px-5 py-3" : "flex flex-wrap gap-2"}>
      {foot ? <span className="mr-auto text-small text-ground-muted">{note}</span> : null}
      {cancel ? (
        <button type="button" aria-label={cancel.name} className={BUTTON_CLASS.secondary} onClick={cancel.onClick}>
          Cancel
        </button>
      ) : null}
      <button type="button" aria-label={name} disabled={disabled} className={BUTTON_CLASS.source} onClick={onDone}>
        {words}
      </button>
    </div>
  );
}

/** The kept entries of an add form, and the makers of new records: the cite form passes them on to its fields. */
export interface KeptAndMade {
  /** The unsaved entries of the add form, kept by the owner while the form is closed (HSA-407), and the call that stores them. Absent: nothing is kept. */
  kept?: KeptEntries | null;
  onKeep?: (entries: KeptEntries | null) => void;
  /** Offers "+ New source: <title>" in the source picker (HSA-407). The draft keeps the new source until the save. Absent: the picker offers none. */
  makeSource?: (title: string) => { id: number; label: string };
  /** Offers "+ New person: <name>" in the "Relayed by" and "Who told us" picker. */
  makePerson?: (name: string) => { id: number; label: string };
}

interface Props extends KeptAndMade {
  what: string;
  offShow?: boolean;
  start: CitationValues;
  recent: readonly RecentEvidence[];
  recordings: readonly Choice[];
  pending: boolean;
  /** The words of the add or save button, before the fact: "Add the citation of". */
  done: string;
  onDone: (values: CitationValues) => void;
  onCancel?: () => void;
  onReset?: () => void;
  /** The line of the form's foot: "The citation joins the show's unsaved changes". Absent: the buttons sit under the fields. */
  note?: string;
  /** More of the "Supported by" card, under the pickers: "Keep this source in hand". */
  support?: ReactNode;
}

/**
 * The fields of one citation (HSA-539): the blue "Supported by" card (A source · A recording ·
 * Someone told us, then the record, "in hand" when it is the source in hand), then the "Details,
 * all optional" card. `done` names the button that adds or saves it. `offShow`: the record is not
 * a show, so a recording is found by the date of its show (HSA-454).
 */
export function CitationFields({ what, start, recent, recordings, offShow = false, pending, done, onDone, onCancel, onReset, kept, onKeep, makeSource, makePerson, note, support }: Props) {
  const id = useId();
  const by = start.by;
  const { hand } = useSourceInHand();
  const [kind, setKind] = useState<Kind>(kept?.kind ?? kindOf(by));
  const [source, setSource] = useState<{ id: number; label: string | null } | null>(by.sourceId ? { id: by.sourceId, label: by.sourceTitle ?? null } : null);
  const [recordingId, setRecordingId] = useState<number | null>(by.recordingId);
  const [recordingLabel, setRecordingLabel] = useState<string | null>(null);
  const [contributor, setContributor] = useState<{ id: number; label: string | null } | null>(by.contributorId ? { id: by.contributorId, label: by.contributorName ?? null } : null);
  // The source that led us to the cited one (item 201).
  const [via, setVia] = useState<{ id: number; label: string | null } | null>(by.viaSourceId ? { id: by.viaSourceId, label: by.viaSourceTitle ?? null } : null);
  const [details, setDetails] = useState<Details>({ place: start.place, citedOn: start.citedOn, excerpt: start.excerpt, note: start.note });
  const { place, citedOn, excerpt } = details;
  const used = lastUsedSources(recent).filter((s) => s.id !== source?.id);
  const ids = supportIds(kind, by, { sourceId: source?.id ?? null, recordingId, contributorId: contributor?.id ?? null, viaSourceId: via?.id ?? null });
  const viaProblem = ids.viaSourceId !== null && ids.viaSourceId === ids.sourceId ? "Pick another source than the one cited." : null;
  const complete = (kind === "source" ? ids.sourceId !== null : kind === "recording" ? ids.recordingId !== null : ids.contributorId !== null) && viaProblem === null;
  // The support the form started with keeps its words; a new one is worded from what is picked.
  const sameSupport = ids.sourceId === by.sourceId && ids.recordingId === by.recordingId && ids.contributorId === by.contributorId && ids.viaSourceId === (by.viaSourceId ?? null);
  const worded = citedByLabel({ ...ids, source: source?.label, via: via?.label, contributor: contributor?.label });
  // A recording found by its show's date is worded by that date, not by its ID alone.
  const label = sameSupport && by.label ? by.label : ids.recordingId !== null && recordingLabel ? worded.replace(`recording #${ids.recordingId}`, recordingLabel) : worded;
  const dateProblem = citedOnProblem(citedOn);
  const recordingChoices = recordingId !== null && !recordings.some((r) => r.id === recordingId) ? [...recordings, { id: recordingId, label: `recording #${recordingId}` }] : recordings;
  const pickerValue = (pick: { id: number; label: string | null } | null, word: string) => (pick ? { id: pick.id, label: pick.label ?? `${word} #${pick.id}` } : null);
  const dirty = !!kept || !sameSupport || place !== start.place || citedOn !== start.citedOn || excerpt !== start.excerpt || details.note !== start.note;
  // Escape never changes the fields: it closes the open list, then the form. Only Cancel discards.
  // The add form's unsaved entries are handed up, so a form that closes keeps them for its next opening.
  const viaSourceTitle = ids.viaSourceId ? (via?.label ?? null) : null;
  const entries: KeptEntries = { values: { by: { ...ids, label, sourceTitle: ids.sourceId ? (source?.label ?? null) : null, contributorName: contributor?.label ?? null, viaSourceTitle }, ...details }, kind };
  useEffect(() => {
    onKeep?.(dirty ? entries : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `entries` is rebuilt each render from the fields below.
  }, [dirty, kind, source, recordingId, contributor, via, details]);
  const cancel = onCancel ? { name: `Cancel the edit of the citation of ${what}`, onClick: onCancel } : onReset ? { name: `Cancel the new citation of ${what}`, onClick: onReset } : null;
  // The button reads "Add the citation"; its name says which fact.
  const words = note !== undefined && done.endsWith(" of") ? done.slice(0, -3) : `${done} ${what}`;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <Card id={`${id}-support`} title="Supported by" kind="sources">
        <KindChips name={`${id}-kind`} kind={kind} onChange={setKind} />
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
              after={source && hand?.sourceId === source.id ? <span className="rounded-control bg-source-tint px-2 py-0.5 text-small font-semibold text-source">in hand</span> : null}
            />
            {/* Item 201: the source where we found the cited one ("via JerryBase"). */}
            <RecordPicker
              kind="source"
              label="Found via (optional)"
              noun="source that led to it"
              value={pickerValue(via, "source")}
              emptyText="Found in the source itself"
              onChange={(choice) => setVia(choice ? { id: choice.id, label: choice.label } : null)}
              onNew={makeSource ? (title) => setVia(makeSource(title)) : undefined}
            />
            {viaProblem ? (
              <p role="alert" className={HINT_CLASS}>
                {viaProblem}
              </p>
            ) : null}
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
          label={kind === "contributor" ? "Who told us" : kind === "recording" ? "Listened by (optional)" : "Relayed by (optional)"}
          noun={kind === "contributor" ? "person who told us" : kind === "recording" ? "person who listened" : "person who relayed it"}
          value={pickerValue(contributor, "contributor")}
          emptyText={kind === "contributor" ? "Nobody picked yet" : kind === "recording" ? "Nobody named" : "Nobody relayed it"}
          onChange={(choice) => setContributor(choice ? { id: choice.id, label: choice.label } : null)}
          onNew={makePerson ? (name) => setContributor(makePerson(name)) : undefined}
        />
        {support}
      </Card>
      <DetailsCard details={details} set={(patch) => setDetails((d) => ({ ...d, ...patch }))} dateProblem={dateProblem} />
      <Actions note={note} name={`${done} ${what}`} words={words} disabled={pending || !complete || dateProblem !== null} onDone={() => onDone(entries.values)} cancel={cancel} />
    </div>
  );
}
