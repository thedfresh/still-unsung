"use client";

import { ServerReviewPanel } from "@/components/admin/drafts/server-review-panel";
import type { ServerReview } from "@/components/admin/drafts/use-server-review";
import { CHOICE_CLASS, CHOICE_INPUT_CLASS } from "@/components/admin/ui/styles";
import type { Change } from "@/lib/shows/draft";
import { MarkWord } from "./editor-context";

interface Props {
  /** The draft's evidence in words. The review shows it from 900 to 1279 px, where the top bar does not. */
  evidence: string;
  changes: Change[];
  ticked: ReadonlySet<string>;
  onToggle: (key: string, on: boolean) => void;
  review: ServerReview;
  onSave: () => void;
  onBack: () => void;
}

/**
 * The show editor's review step: a tick for each change of the draft, then the server's preview
 * of the ticked ones. Save applies that preview as one changeset; the unticked changes stay in
 * the draft.
 */
export function ReviewPanel({ evidence, changes, ticked, onToggle, review, onSave, onBack }: Props) {
  const count = ticked.size;
  return (
    <ServerReviewPanel review={review} saveLabel={`Save ${count} ${count === 1 ? "change" : "changes"}`} onSave={onSave} onBack={onBack}>
      <p className="hidden split:max-xl:block">
        <span className="font-semibold">Evidence for the draft:</span> {evidence}
      </p>
      <p>Tick the changes to save now. The others stay in the draft.</p>
      <ul className="flex flex-col gap-2">
        {changes.map((change) => (
          <li key={change.key} className="flex flex-col gap-1 rounded-control border border-line p-2">
            <label className={CHOICE_CLASS}>
              <input type="checkbox" className={CHOICE_INPUT_CLASS} checked={ticked.has(change.key)} onChange={(e) => onToggle(change.key, e.target.checked)} />
              <span className="font-semibold">{change.title}</span>
              <MarkWord kind={change.kind} />
            </label>
            {change.error ? <p className="font-semibold text-danger">{change.error}</p> : null}
          </li>
        ))}
      </ul>
    </ServerReviewPanel>
  );
}
