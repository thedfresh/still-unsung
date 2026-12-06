"use client";

import { useId, type ReactNode } from "react";
import { IconDelete } from "@/components/admin/ui/icon-delete";
import { COMPACT_INPUT_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { versionName, type VersionDraft } from "@/lib/lyrics/draft";

/**
 * Small controls the lyric page's records share (HSA-371): the place, the passage and the
 * variant each use them, so each is written once.
 */

/** The value of a passage picker that makes a new passage. */
export const NEW_PASSAGE = "new";

/**
 * A record's delete: a trash button with its words beside it. While `refusal` says why it waits,
 * the button is greyed out and described by the reason, then by `children` (the rows that hold it).
 */
export function DeleteWithReason({ words, label, refusal, locked, onDelete, children }: { words: string; label: string; refusal: string | null; locked: boolean; onDelete: () => void; children?: ReactNode }) {
  const reasonId = useId();
  return (
    <>
      <span className="flex items-center gap-2">
        <IconDelete words={words} disabled={refusal !== null || locked} reasonId={refusal ? reasonId : undefined} onClick={onDelete} />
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

/** A "+ Add …" text button at the foot of a list, with an optional hint beside it. */
export function AddButton({ label, locked, onClick, hint }: { label: string; locked: boolean; onClick: () => void; hint?: string }) {
  const button = (
    <button type="button" disabled={locked} className={`${TEXT_BUTTON_CLASS} self-start`} onClick={onClick}>
      {label}
    </button>
  );
  if (!hint) return button;
  return (
    <span className="flex flex-wrap items-center gap-2">
      {button}
      <span className={HINT_CLASS}>{hint}</span>
    </span>
  );
}

/**
 * A picker of the work's passages, with a hidden label: "Pick a passage", each choice, then
 * "+ New passage" when `withNew`. Picking it calls `onNew`; any other choice `onPick`.
 */
export function PassageSelect({ label, value, choices, withNew, onPick, onNew }: { label: string; value: string | null; choices: Array<{ key: string; text: string }>; withNew: boolean; onPick: (key: string | null) => void; onNew: () => void }) {
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value ?? ""}
        aria-invalid={value === null || undefined}
        className={`${COMPACT_INPUT_CLASS} w-40`}
        onChange={(e) => (e.target.value === NEW_PASSAGE ? onNew() : onPick(e.target.value === "" ? null : e.target.value))}
      >
        <option value="">Pick a passage</option>
        {choices.map((choice) => (
          <option key={choice.key} value={choice.key}>
            {choice.text}
          </option>
        ))}
        {withNew ? <option value={NEW_PASSAGE}>+ New passage</option> : null}
      </select>
    </>
  );
}

/** The options of a version picker: each version by its name. */
export function VersionOptions({ versions }: { versions: readonly VersionDraft[] }) {
  return versions.map((choice) => (
    <option key={choice.key} value={choice.key}>
      {versionName(choice)}
    </option>
  ));
}
