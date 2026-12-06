"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { searchPickerAction } from "@/app/admin/picker-action";
import { Line } from "@/components/admin/ui/compact";
import { BUTTON_CLASS, ERROR_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { RecordLink } from "@/components/admin/ui/components";
import { IconAction } from "@/components/admin/ui/icon-action";
import type { PickerChoice, PickerKind } from "@/lib/data/picker";
import { isNewRecord } from "@/lib/records/new-records";
import { adminHref } from "@/lib/record-links";

const INPUT = INPUT_CLASS;
const BUTTON = BUTTON_CLASS.secondary;
/** The chosen record's link on a compact line: the line's text size, 24 px tall. */
const COMPACT_LINK = "inline-flex min-h-6 items-center font-semibold text-gold-darker underline underline-offset-2 hover:text-ink";

interface Props {
  kind: PickerKind;
  /** The field name, for example "Work". */
  label: string;
  /** The current choice, or null for none. */
  value: { id: number; label: string } | null;
  onChange: (choice: PickerChoice | null) => void;
  /** What "none" means, shown when nothing is picked. */
  emptyText: string;
  /** False when the field must have a value: no × "Clear …" button. */
  clearable?: boolean;
  /**
   * Offers "+ new <kind>: <typed name>" (a person, item 152; the show's place or band, HSA-335).
   * Gets the typed name. The caller keeps the new record in its draft with a negative ID.
   */
  onNew?: (name: string) => void;
  /**
   * The compact look (HSA-361): one line with the label, the chosen record as its link, the small
   * text buttons, then `after` (how sure, a cite mark). `"inline"` puts the label just before the
   * value, not in the 120 px label column. The search opens under the line, as before.
   */
  compact?: boolean | "inline";
  /** What follows the picker's controls: on the same line when compact. */
  after?: ReactNode;
}

/** The search box and its results. It closes (and forgets the search) through `onPick` or `onNew`. */
function SearchPanel({ kind, label, onPick, onNew }: { kind: PickerKind; label: string; onPick: (choice: PickerChoice) => void; onNew?: (name: string) => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [results, setResults] = useState<PickerChoice[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function search() {
    setBusy(true);
    setProblem(null);
    const result = await searchPickerAction({ kind, q: text });
    setBusy(false);
    if (result.ok) setResults(result.data);
    else setProblem(result.error.message);
  }

  return (
    <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
      <label htmlFor={id} className={FIELD_CLASS}>
        <span className={LABEL_CLASS}>Search {label.toLowerCase()} by name</span>
        <input
          id={id}
          value={text}
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void search();
            }
          }}
          className={INPUT}
        />
      </label>
      <button type="button" onClick={() => void search()} disabled={busy} aria-busy={busy || undefined} className={`${BUTTON_CLASS.primary} self-start`}>
        {busy ? "Searching…" : "Search"}
      </button>
      {onNew && text.trim() !== "" ? (
        <button type="button" onClick={() => onNew(text)} className={`${BUTTON} self-start text-left`}>
          + new {kind}: {text.trim()}
        </button>
      ) : null}
      {problem ? (
        <p role="alert" className={ERROR_CLASS}>
          {problem}
        </p>
      ) : null}
      {results && results.length === 0 ? <p role="status">No match.</p> : null}
      {results && results.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {results.map((choice) => (
            <li key={choice.id} className="min-w-0 break-words">
              <button type="button" onClick={() => onPick(choice)} className={`${BUTTON} text-left`}>
                Use {choice.label}
              </button>
              {choice.hint ? <p className={HINT_CLASS}>{choice.hint}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Pick one record by searching its name. The search is explicit (a button or Enter), so it works
 * at phone width and with a keyboard. Each result shows its hint: a work shows its variants.
 */
export function RecordPicker({ kind, label, value, onChange, emptyText, clearable = true, onNew, compact = false, after }: Props) {
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);

  function close() {
    setOpen(false);
    setRound((n) => n + 1);
  }

  function pick(choice: PickerChoice | null) {
    onChange(choice);
    close();
  }

  const href = value ? adminHref(kind.replace(/^./, (c) => c.toUpperCase()), value.id) : null;
  const chosen =
    value && isNewRecord(value.id) ? (
      // A record the save will make has no page yet.
      `${value.label} (new ${kind})`
    ) : value && compact && href ? (
      <Link href={href} className={COMPACT_LINK}>
        {value.label}
      </Link>
    ) : value ? (
      // The chosen record links to its admin page (HSA-186).
      <RecordLink href={href}>{value.label}</RecordLink>
    ) : (
      emptyText
    );
  const buttonClass = compact ? TEXT_BUTTON_CLASS : BUTTON;
  const buttons = (
    <>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={buttonClass}>
        {open ? `Close ${label.toLowerCase()} search` : `Find ${label.toLowerCase()}`}
      </button>
      {value && clearable ? (
        <IconAction icon="remove" words={`Clear ${label.toLowerCase()}`} onClick={() => pick(null)} />
      ) : null}
    </>
  );
  const shown = <span className="min-w-0 break-words text-small">{chosen}</span>;

  return (
    <div className={`flex min-w-0 flex-col ${compact ? "gap-1" : "gap-2"}`}>
      {compact === "inline" ? (
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-small font-semibold text-body">{label}:</span>
          {shown}
          {buttons}
          {after}
        </div>
      ) : compact ? (
        <Line label={label}>
          {shown}
          {buttons}
          {after}
        </Line>
      ) : (
        <>
          <p>
            <span className="font-semibold">{label}:</span> {chosen}
          </p>
          <div className="flex flex-wrap items-center gap-2">{buttons}</div>
          {after}
        </>
      )}
      {/* Closed with its button, the search keeps what was typed; a pick starts a fresh one. */}
      <div hidden={!open}>
        <SearchPanel
          key={round}
          kind={kind}
          label={label}
          onPick={pick}
          onNew={
            onNew
              ? (text) => {
                  onNew(text);
                  close();
                }
              : undefined
          }
        />
      </div>
    </div>
  );
}
