"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { searchPickerAction } from "@/app/admin/picker-action";
import { Combobox, useSuggestions, type ComboOption } from "@/components/ui/combobox";
import { INPUT_CLASS } from "@/components/admin/ui/styles";
import { PickerLine } from "@/components/admin/ui/picker-line";
import { recentFirst, rememberPick, searchData } from "@/components/admin/ui/recent-picks";
import type { PickerChoice, PickerKind } from "@/lib/data/picker";
import { isNewRecord } from "@/lib/records/new-records";
import { adminHref } from "@/lib/record-links";

const LINK = "font-semibold text-gold-darker underline underline-offset-2 hover:text-ink";

interface Props {
  kind: PickerKind;
  /** The field name, for example "Work". */
  label: string;
  /** The record in the button and search words ("Find person"), when the label is not a noun: "Relayed by". Default: the label in lower case. */
  noun?: string;
  /** The current choice, or null for none. */
  value: { id: number; label: string } | null;
  onChange: (choice: PickerChoice | null) => void;
  /** What "none" means, shown in grey when nothing is picked. */
  emptyText: string;
  /** False when the field must have a value: no × "Clear …" button. */
  clearable?: boolean;
  /**
   * Makes "+ New <kind>: <typed name>" the last option: it gets the typed name. The caller keeps
   * the new record in its own draft with a negative ID, so one save makes it with the change that
   * uses it.
   */
  onNew?: (name: string) => void;
  /** What follows the line's controls: how sure, a cite mark. */
  after?: ReactNode;
}

const NEW_KEY = "new";

/**
 * The search field and its matches: the shared predictive drop-down (HSA-406). Matches show as you
 * type, the lately picked first. The typed text stays while the line is closed. "+ New <kind>:
 * <typed name>" is the last option where the caller can make one.
 */
function SearchField({
  kind,
  word,
  text,
  setText,
  onPick,
  onNew,
}: {
  kind: PickerKind;
  word: string;
  text: string;
  setText: (text: string) => void;
  onPick: (choice: PickerChoice) => void;
  onNew?: (name: string) => void;
}) {
  const id = useId();
  // The signal is not passed on: a Server Action takes only serializable arguments and cannot be
  // cancelled from the client. `useSuggestions` drops the answer of an aborted ask instead.
  const { items, problem } = useSuggestions(text, async (q) => searchData(await searchPickerAction({ kind, q })));
  const ordered = items ? recentFirst(kind, items) : null;
  const newOption: ComboOption[] = onNew && text.trim() !== "" ? [{ key: NEW_KEY, label: `+ New ${kind}: ${text.trim()}` }] : [];
  // "+ New" waits for the matches, so a quick Enter never takes it before the stored records show.
  const options: ComboOption[] | null = ordered
    ? [
        ...ordered.map((choice) => ({
          key: String(choice.id),
          label: choice.label,
          detail: choice.hint ?? undefined,
        })),
        ...newOption,
      ]
    : null;

  return (
    <>
      <label htmlFor={id} className="sr-only">
        Search {word} by name
      </label>
      <Combobox
        id={id}
        type="text"
        value={text}
        onValueChange={setText}
        options={options}
        listLabel={`Matching ${word}`}
        emptyText="No match."
        problem={problem}
        placeholder={`Search ${word} by name`}
        onSelect={(option) => {
          if (option.key === NEW_KEY) onNew?.(text);
          else {
            const choice = items?.find((c) => String(c.id) === option.key);
            if (choice) onPick(choice);
          }
        }}
        inputClassName={INPUT_CLASS}
      />
    </>
  );
}

/**
 * Pick one record by searching its name: the one picker of the admin (HSA-504). The picked record
 * is a link with × to clear; "None" shows in grey. A click turns the line into the search field,
 * in place. Each match shows its hint: a work shows its variants.
 */
export function RecordPicker({ kind, label, noun, value, onChange, emptyText, clearable = true, onNew, after }: Props) {
  const word = noun ?? label.toLowerCase();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const wrap = useId();

  // A line that opens puts the cursor in its search field.
  useEffect(() => {
    if (open) document.querySelector<HTMLInputElement>(`[data-picker-id="${CSS.escape(wrap)}"] input`)?.focus();
  }, [open, wrap]);

  function pick(choice: PickerChoice | null) {
    if (choice) rememberPick(kind, choice.id);
    onChange(choice);
    setOpen(false);
    setText("");
  }

  const href = value
    ? adminHref(
        kind.replace(/^./, (c) => c.toUpperCase()),
        value.id,
      )
    : null;
  // A record the save will make has no page yet.
  const chosen = value ? (
    isNewRecord(value.id) || !href ? (
      `${value.label} (new ${kind})`
    ) : (
      <Link href={href} className={LINK}>
        {value.label}
      </Link>
    )
  ) : null;

  return (
    // Escape closes the line and keeps what was typed.
    <div data-picker-id={wrap} className="min-w-0" onKeyDown={(event) => (event.key === "Escape" && open ? setOpen(false) : undefined)}>
      <PickerLine
        label={label}
        word={word}
        chosen={chosen}
        emptyText={emptyText}
        onClear={value && clearable ? () => pick(null) : undefined}
        open={open}
        onOpenChange={setOpen}
        after={after}
        search={
          <SearchField
            kind={kind}
            word={word}
            text={text}
            setText={setText}
            onPick={pick}
            onNew={
              onNew
                ? (name) => {
                    onNew(name);
                    setOpen(false);
                    setText("");
                  }
                : undefined
            }
          />
        }
      />
    </div>
  );
}
