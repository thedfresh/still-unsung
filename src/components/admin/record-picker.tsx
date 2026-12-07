"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { searchPickerAction } from "@/app/admin/picker-action";
import { Combobox, useSuggestions, type ComboOption } from "@/components/ui/combobox";
import { Line } from "@/components/admin/ui/compact";
import { BUTTON_CLASS, INPUT_CLASS, LABEL_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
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
  /** The record in the button and search words ("Find person"), when the label is not a noun: "Relayed by". Default: the label in lower case. */
  noun?: string;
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

const NEW_KEY = "new";

/**
 * The search box and its matches: the shared predictive drop-down (HSA-406). Matches show as you
 * type. A pick by click, tap or keyboard closes the panel (and forgets the search) through `onPick`
 * or `onNew`. "+ new <kind>: <typed name>" is the last choice where the caller offers it.
 */
function SearchPanel({ kind, label, onPick, onNew }: { kind: PickerKind; label: string; onPick: (choice: PickerChoice) => void; onNew?: (name: string) => void }) {
  const id = useId();
  const [text, setText] = useState("");
  // The signal is not passed on: a Server Action takes only serializable arguments and cannot be
  // cancelled from the client. `useSuggestions` drops the answer of an aborted ask instead.
  const { items, problem } = useSuggestions(text, async (q) => {
    const result = await searchPickerAction({ kind, q });
    if (!result.ok) throw new Error(result.error.message);
    return result.data;
  });
  const newOption: ComboOption[] = onNew && text.trim() !== "" ? [{ key: NEW_KEY, label: `+ new ${kind}: ${text.trim()}` }] : [];
  // "+ new" waits for the matches, so a quick Enter never takes it before the stored records show.
  const options: ComboOption[] | null = items ? [...items.map((choice) => ({ key: String(choice.id), label: choice.label, detail: choice.hint ?? undefined })), ...newOption] : null;

  return (
    <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
      <label htmlFor={id} className={LABEL_CLASS}>
        Search {label.toLowerCase()} by name
      </label>
      <Combobox
        id={id}
        type="text"
        value={text}
        onValueChange={setText}
        options={options}
        listLabel={`Matching ${label.toLowerCase()}`}
        emptyText="No match."
        problem={problem}
        onSelect={(option) => {
          if (option.key === NEW_KEY) onNew?.(text);
          else {
            const choice = items?.find((c) => String(c.id) === option.key);
            if (choice) onPick(choice);
          }
        }}
        inputClassName={INPUT}
      />
    </div>
  );
}

/**
 * Pick one record by searching its name. Matches show as you type, and each is picked by click, tap
 * or keyboard. Each match shows its hint: a work shows its variants.
 */
export function RecordPicker({ kind, label, noun, value, onChange, emptyText, clearable = true, onNew, compact = false, after }: Props) {
  const word = noun ?? label.toLowerCase();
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
        {open ? `Close ${word} search` : `Find ${word}`}
      </button>
      {value && clearable ? (
        <IconAction icon="remove" words={`Clear ${word}`} onClick={() => pick(null)} />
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
          label={word}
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
