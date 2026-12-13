"use client";

import { useId, type ReactNode } from "react";
import { ChoicePicker, type PickChoice } from "@/components/admin/ui/choice-picker";
import { IconAction } from "@/components/admin/ui/icon-action";
import { HINT_CLASS } from "@/components/admin/ui/styles";
import { SMALL_HEADING } from "@/components/ui/styles";
import { versionName, type VersionDraft } from "@/lib/lyrics/draft";

/**
 * Small controls the lyric page's records share (HSA-371): the place, the passage and the
 * variant each use them, so each is written once.
 */

const BAND_HEADING = SMALL_HEADING;

/** One band of a version, or of a step of the promote flow (HSA-376): a small heading, then its facts. */
export function Band({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 border-t border-line pt-3">
      <h3 id={id} className={BAND_HEADING}>
        {label}
      </h3>
      {children}
    </section>
  );
}

/** A list of what a step waits for, which its button names as its description. */
export function WaitList({ id, problems }: { id: string; problems: readonly string[] }) {
  if (problems.length === 0) return null;
  return (
    <ul id={id} className="flex flex-col gap-1 text-small text-danger">
      {problems.map((problem) => (
        <li key={problem}>{problem}</li>
      ))}
    </ul>
  );
}

/**
 * A record's delete: a trash button with its words beside it. While `refusal` says why it waits,
 * the button is greyed out and described by the reason, then by `children` (the rows that hold it).
 */
export function DeleteWithReason({ words, label, refusal, locked, onDelete, children }: { words: string; label: string; refusal: string | null; locked: boolean; onDelete: () => void; children?: ReactNode }) {
  const reasonId = useId();
  return (
    <>
      <span className="flex items-center gap-2">
        <IconAction icon="delete" words={words} disabled={refusal !== null || locked} reasonId={refusal ? reasonId : undefined} onClick={onDelete} />
        <span aria-hidden="true" className="text-small">
          {label}
        </span>
      </span>
      {refusal ? (
        <div id={reasonId} className={`${HINT_CLASS} flex flex-col`}>
          <span>{refusal}</span>
          {children}
        </div>
      ) : null}
    </>
  );
}

/**
 * The work's passage at a place or a line, on the one picker line (HSA-513). A passage is
 * required, so there is no ×. With `onNew`, "+ New passage" makes one on the work in the same
 * draft; the typed text, if any, is its label.
 */
export function PassagePick({ label, value, choices, onPick, onNew }: { label: string; value: string | null; choices: PickChoice[]; onPick: (key: string) => void; onNew?: (typed: string) => void }) {
  return <ChoicePicker label={label} word="passage" value={value} choices={choices} emptyText="No passage yet" clearable={false} onPick={(key) => (key === null ? undefined : onPick(key))} onNew={onNew} />;
}

/** The choices of a version picker: each version by its name. */
export const versionChoices = (versions: readonly VersionDraft[]): PickChoice[] => versions.map((version) => ({ key: version.key, label: versionName(version) }));
