"use client";

import { useEffect, useId, useRef, useState } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from "@/components/admin/ui/styles";
import {
  citationDetails,
  citationLine,
  citedByLabel,
  citedByOfEvidence,
  citedOnProblem,
  factOf,
  factWords,
  lastUsedSources,
  valuesOf,
  type CitationValues,
  type CitedBy,
  type PanelCitation,
} from "@/lib/citations/cite";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";

/** A record to pick, by its ID and its words. */
interface Choice {
  id: number;
  label: string;
}

/** What a cite form needs from the editor around it. One record, one or more of its facts. */
export interface CiteProps {
  /** The record in words: "the show", "set 2", "segment 3 Test Song". */
  name: string;
  /** The facts the form may cite (aspects); null is the whole record. A cite mark gives one; a ⋯ menu gives the record's list. */
  aspects: readonly (string | null)[];
  /** Every citation of the record in the draft; undefined while the record is not saved yet. */
  citations: readonly PanelCitation[] | undefined;
  /** The evidence the draft names, the default support of a new citation. */
  evidence: EvidenceChoice;
  recent: readonly RecentEvidence[];
  /** The show's recordings: what "Recording" offers. */
  recordings: readonly Choice[];
  pending: boolean;
  onAdd: (aspect: string | null, values: CitationValues) => void;
  onEdit: (key: string, values: CitationValues) => void;
  onRemove: (key: string, removed: boolean) => void;
}

type Kind = "source" | "recording" | "contributor";

const KINDS: Array<[Kind, string]> = [
  ["source", "Source"],
  ["recording", "Recording"],
  ["contributor", "Contributor only"],
];

/** The form's start: the support and the other values, for a new citation or one to edit. */
interface Start {
  values: CitationValues;
  /** The source's title and the contributor's name, when known. */
  sourceTitle: string | null;
  contributorName: string | null;
}

const NO_SUPPORT: CitedBy = { sourceId: null, recordingId: null, contributorId: null, label: "" };

/** A new citation starts from the draft's evidence, when it names a source, a recording or a contributor. */
function startOfEvidence(evidence: EvidenceChoice, recent: readonly RecentEvidence[]): Start {
  const used = evidence.kind === "recent" ? recent.find((r) => JSON.stringify(r.evidence) === JSON.stringify(evidence.evidence)) : undefined;
  const fromDraft = citedByOfEvidence(evidence, used?.label ?? null);
  const values = { by: "error" in fromDraft ? NO_SUPPORT : fromDraft.by, place: "error" in fromDraft ? "" : fromDraft.place, citedOn: "", excerpt: "", note: "" };
  return { values, sourceTitle: used?.names?.source ?? null, contributorName: used?.names?.contributor ?? null };
}

const kindOf = (by: CitedBy): Kind => (by.sourceId ? "source" : by.recordingId ? "recording" : by.contributorId ? "contributor" : "source");

/**
 * The fields of one citation: what supports it (Source · Recording · Contributor only), then
 * place, cited on, contributor, the private excerpt and how strong it is. `done` names the button
 * that adds or saves it.
 */
function CitationFields({ what, start, recent, recordings, pending, done, onDone, onCancel }: { what: string; start: Start; recent: readonly RecentEvidence[]; recordings: readonly Choice[]; pending: boolean; done: string; onDone: (values: CitationValues) => void; onCancel?: () => void }) {
  const id = useId();
  const by = start.values.by;
  const [kind, setKind] = useState<Kind>(kindOf(by));
  const [source, setSource] = useState<{ id: number; label: string | null } | null>(by.sourceId ? { id: by.sourceId, label: start.sourceTitle } : null);
  const [recordingId, setRecordingId] = useState<number | null>(by.recordingId);
  const [contributor, setContributor] = useState<{ id: number; label: string | null } | null>(by.contributorId ? { id: by.contributorId, label: start.contributorName } : null);
  const [place, setPlace] = useState(start.values.place);
  const [citedOn, setCitedOn] = useState(start.values.citedOn);
  const [excerpt, setExcerpt] = useState(start.values.excerpt);
  const [note, setNote] = useState(start.values.note);
  const used = lastUsedSources(recent).filter((s) => s.id !== source?.id);
  const ids = { sourceId: kind === "source" ? (source?.id ?? null) : null, recordingId: kind === "recording" ? recordingId : null, contributorId: contributor?.id ?? null };
  const complete = kind === "source" ? ids.sourceId !== null : kind === "recording" ? ids.recordingId !== null : ids.contributorId !== null;
  // The support the form started with keeps its words; a new one is worded from what is picked.
  const sameSupport = ids.sourceId === by.sourceId && ids.recordingId === by.recordingId && ids.contributorId === by.contributorId;
  const label = sameSupport && by.label ? by.label : citedByLabel({ ...ids, source: source?.label, contributor: contributor?.label });
  const dateProblem = citedOnProblem(citedOn);
  const recordingChoices = recordingId !== null && !recordings.some((r) => r.id === recordingId) ? [...recordings, { id: recordingId, label: `recording #${recordingId}` }] : recordings;
  const pickerValue = (pick: { id: number; label: string | null } | null, word: string) => (pick ? { id: pick.id, label: pick.label ?? `${word} #${pick.id}` } : null);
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
            <RecordPicker kind="source" label="Source" value={pickerValue(source, "source")} emptyText="No source picked yet" onChange={(choice) => setSource(choice ? { id: choice.id, label: choice.label } : null)} />
          </>
        ) : null}
        {kind === "recording" ? (
          recordingChoices.length === 0 ? (
            <p className={HINT_CLASS}>This show has no recordings yet. Cite a source or a contributor.</p>
          ) : (
            <label className={FIELD_CLASS}>
              Recording of this show
              <select value={recordingId ?? ""} onChange={(e) => setRecordingId(e.target.value === "" ? null : Number(e.target.value))} className={INPUT_CLASS}>
                <option value="">Pick a recording</option>
                {recordingChoices.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          )
        ) : null}
      </fieldset>
      <RecordPicker
        kind="person"
        label="Contributor"
        value={pickerValue(contributor, "contributor")}
        emptyText={kind === "contributor" ? "No contributor picked yet" : "No contributor (optional with a source or a recording)"}
        onChange={(choice) => setContributor(choice ? { id: choice.id, label: choice.label } : null)}
      />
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
          onClick={() => onDone({ by: { ...ids, label }, place, citedOn, excerpt, note })}
        >
          {done} {what}
        </button>
        {onCancel ? (
          <button type="button" className={BUTTON_CLASS.secondary} onClick={onCancel}>
            Cancel the edit of the citation of {what}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The citations of one fact, each with its details, Edit and Remove; a removed stored one stays,
 * struck out, with Keep. Edit opens the citation's fields in its place.
 */
function CitedList({ what, aspect, props, editing, setEditing, onSettled }: { what: string; aspect: string | null; props: CiteProps; editing: string | null; setEditing: (key: string | null) => void; onSettled: () => void }) {
  const mine = (props.citations ?? []).filter((c) => c.aspect === aspect);
  if (mine.length === 0) return <p>No citation of {what} yet.</p>;
  return (
    <ul aria-label={`Citations of ${what}`} className="flex flex-col gap-3">
      {mine.map((c) => (
        <li key={c.key} className="flex flex-col gap-1 border-b border-line pb-2 last:border-b-0">
          <span className={c.removed ? "font-semibold line-through" : "font-semibold"}>{citationLine(c)}</span>
          {citationDetails(c).map((line) => (
            <span key={line} className={`text-small ${c.removed ? "line-through" : ""}`}>
              {line}
            </span>
          ))}
          {editing === c.key ? (
            <CitationFields
              what={what}
              start={{ values: valuesOf(c), sourceTitle: null, contributorName: null }}
              recent={props.recent}
              recordings={props.recordings}
              pending={props.pending}
              done="Save the citation of"
              onDone={(values) => {
                props.onEdit(c.key, values);
                onSettled();
              }}
              onCancel={onSettled}
            />
          ) : (
            <span className="flex flex-wrap gap-2">
              {c.removed ? null : (
                <button type="button" disabled={props.pending} className={BUTTON_CLASS.secondary} onClick={() => setEditing(c.key)}>
                  Edit the citation {citationLine(c)}
                </button>
              )}
              <button type="button" disabled={props.pending} className={BUTTON_CLASS.secondary} onClick={() => props.onRemove(c.key, !c.removed)}>
                {c.removed ? "Keep" : "Remove"} the citation {citationLine(c)}
              </button>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * The form that cites one fact of a record, or the whole record (HSA-355): the fact's citations
 * with Edit and Remove, then a new one. A new citation starts from the draft's evidence. It names
 * a source (found by title, the ones last used first), a recording of the show, or only a
 * contributor, then a place, the date it was cited, a contributor, a private excerpt and how
 * strong it is. The citation goes into the draft and saves with the rest.
 */
export function CiteForm(props: CiteProps) {
  const { name, aspects, citations, evidence, recent, recordings, pending, onAdd } = props;
  const [aspect, setAspect] = useState<string | null>(aspects[0] ?? null);
  const [editing, setEditing] = useState<string | null>(null);
  // A new form after each add, so its fields start again from the draft's evidence. After an add
  // or an edit the focus stays in the form, so Escape still closes it.
  const [added, setAdded] = useState(0);
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (added > 0) group.current?.focus();
  }, [added]);
  if (!citations) return <p>Save {name} first: a citation hangs from a saved record.</p>;
  const what = factOf(aspect, name);
  const fromDraft = citedByOfEvidence(evidence, null);
  return (
    <div ref={group} tabIndex={-1} role="group" aria-label={`Cite ${what}`} className="flex flex-col gap-3 focus-visible:outline-2 focus-visible:outline-ink">
      {aspects.length > 1 ? (
        <label className={FIELD_CLASS}>
          Fact of {name} to cite
          <select
            value={aspect ?? ""}
            onChange={(e) => {
              setAspect(e.target.value === "" ? null : e.target.value);
              setEditing(null);
            }}
            className={INPUT_CLASS}
          >
            {aspects.map((a) => (
              <option key={a ?? ""} value={a ?? ""}>
                {factWords(a)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <CitedList
        what={what}
        aspect={aspect}
        props={props}
        editing={editing}
        setEditing={setEditing}
        onSettled={() => {
          setEditing(null);
          setAdded((n) => n + 1);
        }}
      />
      {editing === null ? (
        <section aria-label={`Add a citation of ${what}`} className="flex flex-col gap-3">
          <h4 className={LABEL_CLASS}>Add a citation</h4>
          <CitationFields
            key={added}
            what={what}
            start={startOfEvidence(evidence, recent)}
            recent={recent}
            recordings={recordings}
            pending={pending}
            done="Add the citation of"
            onDone={(values) => {
              onAdd(aspect, values);
              setAdded((n) => n + 1);
            }}
          />
          {"error" in fromDraft ? <p className={HINT_CLASS}>{fromDraft.error}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
