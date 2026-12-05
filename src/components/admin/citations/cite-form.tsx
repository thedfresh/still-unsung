"use client";

import { useId, useState } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from "@/components/admin/ui/styles";
import { citationLine, citedByLabel, citedByOfEvidence, factWords, type CitedBy, type PanelCitation } from "@/lib/citations/cite";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";

/** What a cite form needs from the editor around it. One record, one or more of its facts. */
export interface CiteProps {
  /** The record in words: "the show", "set 2", "segment 3 Test Song". */
  name: string;
  /** The facts the form may cite (aspects). A cite mark gives one; a row's menu gives the row's list. */
  aspects: readonly string[];
  /** Every citation of the record in the draft; undefined while the record is not saved yet. */
  citations: readonly PanelCitation[] | undefined;
  /** The evidence the draft names, the default support of a new citation. */
  evidence: EvidenceChoice;
  recent: readonly RecentEvidence[];
  pending: boolean;
  onAdd: (aspect: string, by: CitedBy, place: string, note: string) => void;
  onRemove: (key: string, removed: boolean) => void;
}

/** The draft's evidence in words, when the page has them: a recent choice names itself. */
const evidenceLabel = (choice: EvidenceChoice, recent: readonly RecentEvidence[]) =>
  choice.kind === "recent" ? (recent.find((r) => JSON.stringify(r.evidence) === JSON.stringify(choice.evidence))?.label ?? null) : null;

/** The citations of one fact, each with Remove; a removed stored one stays, struck out, with Keep. */
function CitedList({ name, aspect, citations, pending, onRemove }: { name: string; aspect: string; citations: readonly PanelCitation[]; pending: boolean; onRemove: CiteProps["onRemove"] }) {
  const mine = citations.filter((c) => c.aspect === aspect);
  const what = `${factWords(aspect)} of ${name}`;
  if (mine.length === 0) return <p>No citation of {what} yet.</p>;
  return (
    <ul aria-label={`Citations of ${what}`} className="flex flex-col gap-2">
      {mine.map((c) => (
        <li key={c.key} className="flex flex-wrap items-center gap-2">
          <span className={c.removed ? "line-through" : ""}>{citationLine(c)}</span>
          <button type="button" disabled={pending} className={BUTTON_CLASS.secondary} onClick={() => onRemove(c.key, !c.removed)}>
            {c.removed ? "Keep" : "Remove"} the citation {citationLine(c)}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The form that cites one fact of a record: the fact's citations with Remove, then a new one. The
 * support is the draft's evidence by default, or a source found by its title. A place in the
 * source and a note are optional. The citation goes into the draft and saves with the rest.
 */
export function CiteForm({ name, aspects, citations, evidence, recent, pending, onAdd, onRemove }: CiteProps) {
  const id = useId();
  const fromDraft = citedByOfEvidence(evidence, evidenceLabel(evidence, recent));
  const [aspect, setAspect] = useState(aspects[0]);
  const [use, setUse] = useState<"draft" | "find">("error" in fromDraft ? "find" : "draft");
  const [source, setSource] = useState<{ id: number; label: string } | null>(null);
  const [place, setPlace] = useState("error" in fromDraft ? "" : fromDraft.place);
  const [note, setNote] = useState("");
  if (!citations) return <p>Save {name} first: a citation hangs from a saved record.</p>;
  const what = `${factWords(aspect)} of ${name}`;
  const picked: CitedBy | null =
    use === "draft" ? ("error" in fromDraft ? null : fromDraft.by) : source ? { sourceId: source.id, recordingId: null, contributorId: null, label: citedByLabel({ source: source.label, sourceId: source.id, recordingId: null, contributorId: null }) } : null;
  return (
    <div role="group" aria-label={`Cite ${what}`} className="flex flex-col gap-3">
      {aspects.length > 1 ? (
        <label className={FIELD_CLASS}>
          Fact of {name} to cite
          <select value={aspect} onChange={(e) => setAspect(e.target.value)} className={INPUT_CLASS}>
            {aspects.map((a) => (
              <option key={a} value={a}>
                {factWords(a)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <CitedList name={name} aspect={aspect} citations={citations} pending={pending} onRemove={onRemove} />
      <fieldset className="flex flex-col gap-2">
        <legend className={LABEL_CLASS}>Supported by</legend>
        <label className={CHOICE_CLASS}>
          <input type="radio" name={`${id}-use`} className={CHOICE_INPUT_CLASS} disabled={"error" in fromDraft} checked={use === "draft"} onChange={() => setUse("draft")} />
          The draft&apos;s evidence{"error" in fromDraft ? "" : `: ${fromDraft.by.label}`}
        </label>
        {"error" in fromDraft ? <p className={HINT_CLASS}>{fromDraft.error}</p> : null}
        <label className={CHOICE_CLASS}>
          <input type="radio" name={`${id}-use`} className={CHOICE_INPUT_CLASS} checked={use === "find"} onChange={() => setUse("find")} />
          A source found by its title
        </label>
        {use === "find" ? <RecordPicker kind="source" label="Source" value={source} emptyText="No source picked yet" onChange={(choice) => setSource(choice ? { id: choice.id, label: choice.label } : null)} /> : null}
      </fieldset>
      <label className={FIELD_CLASS}>
        Where in it: page, track or time (optional)
        <input value={place} onChange={(e) => setPlace(e.target.value)} className={INPUT_CLASS} />
      </label>
      <label className={FIELD_CLASS}>
        Note on the citation (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} className={INPUT_CLASS} />
      </label>
      <button
        type="button"
        disabled={pending || picked === null}
        className={`${BUTTON_CLASS.primary} self-start`}
        onClick={() => {
          if (!picked) return;
          onAdd(aspect, picked, place, note);
          setNote("");
        }}
      >
        Add the citation of {what}
      </button>
    </div>
  );
}
