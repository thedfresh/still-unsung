"use client";

import { useId } from "react";
import { CHOICE_CLASS, CHOICE_INPUT_CLASS, HINT_CLASS } from "./styles";

/** The words of the switch: the same on every note (HSA-505). */
export const VISIBILITY_WORDS = {
  private: { name: "Private", hint: "Only admins see it." },
  public: { name: "Public", hint: "Readers see it." },
} as const;

/**
 * The one Public/Private switch of a note (HSA-505). It decides who sees the note, never the
 * record: the record keeps its own visibility. `title` names the note for a screen reader, as in
 * "note 1 on the show". One word each way, on every note, in every editor.
 */
export function VisibilitySwitch({ title, value, onChange, disabled = false }: { title: string; value: boolean; onChange: (readersSee: boolean) => void; disabled?: boolean }) {
  const group = useId();
  const words = value ? VISIBILITY_WORDS.public : VISIBILITY_WORDS.private;
  return (
    <div role="radiogroup" aria-label={`Who sees ${title}`} className="flex flex-wrap items-center gap-x-5 gap-y-1">
      {([false, true] as const).map((readersSee) => (
        <label key={String(readersSee)} className={CHOICE_CLASS}>
          <input type="radio" name={group} className={CHOICE_INPUT_CLASS} checked={value === readersSee} disabled={disabled} onChange={() => onChange(readersSee)} />
          {readersSee ? VISIBILITY_WORDS.public.name : VISIBILITY_WORDS.private.name}
        </label>
      ))}
      <span className={HINT_CLASS}>{words.hint}</span>
    </div>
  );
}
