"use client";

import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS } from "@/components/admin/ui/styles";
import type { Change } from "@/lib/shows/draft";
import { MarkWord } from "./editor-context";

interface Props {
  changes: Change[];
  ticked: ReadonlySet<string>;
  onToggle: (key: string, on: boolean) => void;
  onSave: () => void;
  onBack: () => void;
  pending: boolean;
}

/** Every change of the draft, with before and after and a tick. Save sends the ticked ones as one changeset. */
export function ReviewPanel({ changes, ticked, onToggle, onSave, onBack, pending }: Props) {
  const count = ticked.size;
  return (
    <section aria-labelledby="review-title" className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto rounded-card border-2 border-gold-darker bg-paper p-3">
      <h2 id="review-title" className="text-lg font-semibold">
        Review the changes
      </h2>
      <p>Tick the changes to save now. The others stay in the draft.</p>
      <ul className="flex flex-col gap-3">
        {changes.map((change) => (
          <li key={change.key} className="flex flex-col gap-1 rounded-control border border-line p-2">
            <label className={CHOICE_CLASS}>
              <input type="checkbox" className={CHOICE_INPUT_CLASS} checked={ticked.has(change.key)} onChange={(e) => onToggle(change.key, e.target.checked)} />
              <span className="font-semibold">{change.title}</span>
              <MarkWord kind={change.kind} />
            </label>
            {change.error ? <p className="font-semibold text-danger">{change.error}</p> : null}
            <ul className="flex flex-col gap-1 ps-8 text-small">
              {change.lines.map((line) => (
                <li key={line.field} className="break-words">
                  <span className="font-semibold">{line.field}:</span> <span>Before: {line.before ?? "empty"}</span>
                  {" · "}
                  <span>After: {line.after ?? "empty"}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending || count === 0} className={BUTTON_CLASS.save} onClick={onSave}>
          {pending ? "Saving…" : `Save ${count} ${count === 1 ? "change" : "changes"}`}
        </button>
        <button type="button" disabled={pending} className={BUTTON_CLASS.secondary} onClick={onBack}>
          Back to editing
        </button>
      </div>
    </section>
  );
}
