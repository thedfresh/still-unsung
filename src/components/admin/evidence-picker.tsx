"use client";

import { useId } from "react";
import { CHOICE_CLASS, CHOICE_INPUT_CLASS, FIELD_CLASS, INPUT_CLASS, LABEL_CLASS } from "@/components/admin/ui/styles";
import { RecordingPicker } from "@/components/admin/recording-picker";
import { RecordPicker } from "@/components/admin/record-picker";
import { OTHER_LABEL, type EvidenceChoice } from "@/lib/evidence-choice";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";

interface Props {
  value: EvidenceChoice;
  onChange: (choice: EvidenceChoice) => void;
  /** The user's most recent choices (at most five), each one click. */
  recent: RecentEvidence[];
  /** The legend of the choice; a list page names every change it makes (HSA-435). */
  legend?: string;
}

const INPUT = INPUT_CLASS;

type Other = Extract<EvidenceChoice, { kind: "other" }>;

/**
 * The record the evidence names, found by name: a source or a contributor by a search, a
 * recording by the date of its show. Nobody types an ID (HSA-454). A pick keeps the record's
 * name beside its ID, so the picker shows the name.
 */
function OtherPick({ other, onChange }: { other: Other; onChange: (choice: EvidenceChoice) => void }) {
  const id = Number(other.id);
  const picked = Number.isInteger(id) && id > 0 ? { id, label: other.label || `${OTHER_LABEL[other.type].toLowerCase()} #${id}` } : null;
  const set = (choice: { id: number; label: string } | null) => onChange({ ...other, id: choice ? String(choice.id) : "", label: choice?.label ?? "" });
  if (other.type === "recording") return <RecordingPicker value={picked} onChange={set} />;
  // No "+ New": the evidence of a save names a stored record; the save cannot make its own evidence.
  return <RecordPicker key={other.type} kind={other.type === "source" ? "source" : "person"} label={OTHER_LABEL[other.type]} value={picked} emptyText={`No ${OTHER_LABEL[other.type].toLowerCase()} picked yet`} onChange={(choice) => set(choice ? { id: choice.id, label: choice.label } : null)} />;
}

/**
 * The evidence of a save, named once: "my own knowledge" (the quick choice), a recent choice,
 * or a source, recording or contributor by number. A save always has one.
 */
export function EvidencePicker({ value, onChange, recent, legend = "Evidence for this change" }: Props) {
  const name = useId();
  const other = value.kind === "other" ? value : null;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={LABEL_CLASS}>{legend}</legend>
      <label className={CHOICE_CLASS}>
        <input type="radio" className={CHOICE_INPUT_CLASS} name={name} checked={value.kind === "own"} onChange={() => onChange({ kind: "own" })} />
        My own knowledge
      </label>
      {recent.map((choice) => (
        <label key={choice.label} className={CHOICE_CLASS}>
          <input
            type="radio"
            className={CHOICE_INPUT_CLASS}
            name={name}
            checked={value.kind === "recent" && JSON.stringify(value.evidence) === JSON.stringify(choice.evidence)}
            onChange={() => onChange({ kind: "recent", evidence: choice.evidence })}
          />
          {choice.label}
        </label>
      ))}
      <label className={CHOICE_CLASS}>
        <input
          type="radio"
          className={CHOICE_INPUT_CLASS}
          name={name}
          checked={other !== null}
          onChange={() => onChange({ kind: "other", type: "source", id: "", place: "", label: "" })}
        />
        A source, a recording or a contributor
      </label>
      {other ? (
        <div className="ml-6 flex flex-col gap-2">
          <label className={FIELD_CLASS}>
            <span className={LABEL_CLASS}>Kind</span>
            <select value={other.type} onChange={(e) => onChange({ ...other, type: e.target.value as typeof other.type, id: "", label: "" })} className={INPUT}>
              {(Object.keys(OTHER_LABEL) as Array<keyof typeof OTHER_LABEL>).map((type) => (
                <option key={type} value={type}>
                  {OTHER_LABEL[type]}
                </option>
              ))}
            </select>
          </label>
          <OtherPick other={other} onChange={onChange} />
          <label className={FIELD_CLASS}>
            <span className={LABEL_CLASS}>Page or time (optional)</span>
            <input value={other.place} maxLength={500} onChange={(e) => onChange({ ...other, place: e.target.value })} className={INPUT} />
          </label>
        </div>
      ) : null}
    </fieldset>
  );
}
