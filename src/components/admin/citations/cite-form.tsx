"use client";

import { useEffect, useRef, useState } from "react";
import { IconAction } from "@/components/admin/ui/icon-action";
import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from "@/components/admin/ui/styles";
import { citationDetails, citationLine, citedByOfEvidence, factOf, factWords, valuesOf, type CitationValues, type CitedBy, type PanelCitation } from "@/lib/citations/cite";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";
import { CitationFields, type Choice, type KeptEntries } from "./citation-fields";
import { useSourceInHand } from "./source-in-hand";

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
  /** The record is not a show (HSA-454): "Recording" finds a recording by the date of its show, not in the show's own list. */
  offShow?: boolean;
  pending: boolean;
  onAdd: (aspect: string | null, values: CitationValues) => void;
  onEdit: (key: string, values: CitationValues) => void;
  onRemove: (key: string, removed: boolean) => void;
  /** Bulk mode (HSA-359, "Cite ticked…"): the form adds one citation to many records, so it lists none. */
  bulk?: boolean;
  /** The unsaved entries of the add form, kept by the owner while the form is closed (HSA-407), and the call that stores them. Absent: nothing is kept. */
  kept?: KeptEntries | null;
  onKeep?: (entries: KeptEntries | null) => void;
  /** Offers "+ new source: <title>" in the source picker (HSA-407). The draft keeps the new source until the save. Absent: the picker offers none. */
  makeSource?: (title: string) => { id: number; label: string };
  /** Offers "+ new person: <name>" in the "Relayed by" and contributor picker. */
  makePerson?: (name: string) => { id: number; label: string };
}

const NO_SUPPORT: CitedBy = { sourceId: null, recordingId: null, contributorId: null, label: "" };

/** A new citation starts from the draft's evidence, when it names a source, a recording or a contributor. */
function startOfEvidence(evidence: EvidenceChoice, recent: readonly RecentEvidence[]): CitationValues {
  const used = evidence.kind === "recent" ? recent.find((r) => JSON.stringify(r.evidence) === JSON.stringify(evidence.evidence)) : undefined;
  const fromDraft = citedByOfEvidence(evidence, used?.label ?? null);
  const by = "error" in fromDraft ? NO_SUPPORT : { ...fromDraft.by, sourceTitle: used?.names?.source ?? null, contributorName: used?.names?.contributor ?? null };
  return { by, place: "error" in fromDraft ? "" : fromDraft.place, citedOn: "", excerpt: "", note: "" };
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
              start={valuesOf(c)}
              recent={props.recent}
              recordings={props.recordings}
              offShow={props.offShow}
              pending={props.pending}
              makeSource={props.makeSource}
              makePerson={props.makePerson}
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
              {c.removed ? (
                <button type="button" disabled={props.pending} className={BUTTON_CLASS.secondary} onClick={() => props.onRemove(c.key, false)}>
                  Keep the citation {citationLine(c)}
                </button>
              ) : (
                <IconAction icon="remove" words={`Remove the citation ${citationLine(c)}`} disabled={props.pending} onClick={() => props.onRemove(c.key, true)} />
              )}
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
  const { hand, keep } = useSourceInHand();
  const [keepInHand, setKeepInHand] = useState(false);
  useEffect(() => {
    if (added > 0) group.current?.focus();
  }, [added]);
  // Hooks above; this early return follows them.
  if (!citations) return <p>Save {name} first: a citation hangs from a saved record.</p>;
  const bulk = !!props.bulk;
  // Bulk mode names the rows, not one fact of a record: "Add to the 3 ticked rows".
  const what = bulk ? name : factOf(aspect, name);
  const fromDraft = citedByOfEvidence(evidence, null);
  return (
    <div ref={group} tabIndex={-1} role="group" aria-label={bulk ? `Cite for ${name}` : `Cite ${what}`} className="flex flex-col gap-3 focus-visible:outline-2 focus-visible:outline-ink">
      {aspects.length > 1 ? (
        <label className={FIELD_CLASS}>
          {bulk ? "Cite for each ticked row:" : `Fact of ${name} to cite`}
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
      {props.bulk ? null : <CitedList
        what={what}
        aspect={aspect}
        props={props}
        editing={editing}
        setEditing={setEditing}
        onSettled={() => {
          setEditing(null);
          setAdded((n) => n + 1);
        }}
      />}
      {editing === null ? (
        <section aria-label={bulk ? `Add a citation to ${name}` : `Add a citation of ${what}`} className="flex flex-col gap-3">
          <h4 className={LABEL_CLASS}>Add a citation</h4>
          <CitationFields
            key={added}
            what={what}
            start={props.kept?.values ?? startOfEvidence(evidence, recent)}
            kept={props.kept}
            onKeep={props.onKeep}
            recent={recent}
            recordings={recordings}
            offShow={props.offShow}
            pending={pending}
            makeSource={props.makeSource}
            makePerson={props.makePerson}
            done={bulk ? "Add to" : "Add the citation of"}
            onReset={() => {
              props.onKeep?.(null);
              setAdded((n) => n + 1);
            }}
            onDone={(values) => {
              onAdd(aspect, values);
              // A source in hand stays in hand; a new tick keeps this one (HSA-501), with the page and quote just used.
              const source = values.by.sourceId;
              // A source made new in this draft has no stored ID yet, so another record cannot cite it.
              if (source !== null && source > 0 && (keepInHand || hand?.sourceId === source)) {
                keep({ sourceId: source, title: values.by.sourceTitle ?? hand?.title ?? values.by.label, place: values.place, excerpt: values.excerpt, note: values.note });
              }
              props.onKeep?.(null);
              setAdded((n) => n + 1);
            }}
          />
          {bulk ? null : (
            <label className={CHOICE_CLASS}>
              <input type="checkbox" className={CHOICE_INPUT_CLASS} checked={keepInHand} onChange={(e) => setKeepInHand(e.target.checked)} />
              Keep this source in hand
            </label>
          )}
          {"error" in fromDraft ? <p className={HINT_CLASS}>{fromDraft.error}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
