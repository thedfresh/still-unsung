"use client";

import { ServerReviewPanel } from "@/components/admin/drafts/server-review-panel";
import type { ServerReview } from "@/components/admin/drafts/use-server-review";
import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS } from "@/components/admin/ui/styles";
import type { Change } from "@/lib/shows/draft";
import { MarkWord } from "./editor-context";
import type { ConflictView } from "./use-show-draft";

interface Props {
  /** The draft's evidence in words. The review shows it from 900 to 1279 px, where the top bar does not. */
  evidence: string;
  changes: Change[];
  ticked: ReadonlySet<string>;
  onToggle: (key: string, on: boolean) => void;
  /** HSA-395: the records where a copied proposal and the draft differ, settled one by one before a save. */
  conflicts: ConflictView[];
  onSettle: (key: string, side: "mine" | "theirs") => void;
  review: ServerReview;
  onSave: () => void;
  onBack: () => void;
}

/** One side of a conflict in words: the values where it differs from the other side, or what it does to the record. */
function sideWords(change: Change | null, other: Change | null): string[] {
  if (!change) return ["As stored"];
  if (change.kind === "removed") return ["Removes it"];
  const afterOf = new Map((other?.kind === "removed" ? [] : (other?.lines ?? [])).map((line) => [line.field, line.after]));
  const lines = change.lines.filter((line) => afterOf.get(line.field) !== line.after);
  return (lines.length > 0 ? lines : change.lines).map((line) => `${line.field}: ${line.after ?? "none"}`);
}

/** HSA-395: each conflict of a copied proposal, with both sides and the two ways to settle it. */
function Conflicts({ conflicts, onSettle }: { conflicts: ConflictView[]; onSettle: Props["onSettle"] }) {
  return (
    <section aria-labelledby="conflicts-title" className="flex flex-col gap-2 rounded-control border-2 border-proposed p-2">
      <h3 id="conflicts-title" className="font-semibold">
        {conflicts.length === 1 ? "1 conflict" : `${conflicts.length} conflicts`} with the agent&apos;s proposal
      </h3>
      <p>Your draft and the proposal change these records differently. Your draft keeps its own until you settle each one.</p>
      <ul className="flex flex-col gap-2">
        {conflicts.map((conflict) => (
          <li key={conflict.key} role="group" aria-label={`Conflict: ${conflict.title}`} className="flex flex-col gap-1 rounded-control border border-line p-2">
            <span className="font-semibold">{conflict.title}</span>
            <p>
              <span className="font-semibold">Yours:</span> {conflict.evidence ? conflict.evidence.mine : sideWords(conflict.mine, conflict.theirs).join("; ")}
            </p>
            <p>
              <span className="font-semibold">The agent&apos;s:</span> {conflict.evidence ? conflict.evidence.theirs : sideWords(conflict.theirs, conflict.mine).join("; ")}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={BUTTON_CLASS.secondary} onClick={() => onSettle(conflict.key, "mine")}>
                Keep mine
              </button>
              <button type="button" className={BUTTON_CLASS.proposed} onClick={() => onSettle(conflict.key, "theirs")}>
                Take the agent&apos;s
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The show editor's review step: a tick for each change of the draft, then the server's preview
 * of the ticked ones. Save applies that preview as one changeset; the unticked changes stay in
 * the draft.
 */
export function ReviewPanel({ evidence, changes, ticked, onToggle, conflicts, onSettle, review, onSave, onBack }: Props) {
  const count = ticked.size;
  return (
    <ServerReviewPanel review={review} saveLabel={`Save ${count} ${count === 1 ? "change" : "changes"}`} onSave={onSave} onBack={onBack}>
      <p className="hidden split:max-xl:block">
        <span className="font-semibold">Evidence for the draft:</span> {evidence}
      </p>
      {conflicts.length > 0 ? <Conflicts conflicts={conflicts} onSettle={onSettle} /> : null}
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
