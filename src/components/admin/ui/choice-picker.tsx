"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Combobox, type ComboOption } from "@/components/ui/combobox";
import { PickerLine } from "@/components/admin/ui/picker-line";
import { INPUT_CLASS } from "@/components/admin/ui/styles";
import { sameName } from "@/components/admin/record-picker";
import { foldName } from "@/lib/fold-name";

/** One choice of a list the draft holds: a passage, a version, a recording cited. */
export interface PickChoice {
  key: string;
  label: string;
  /** A short second line: where the version sings the passage. */
  detail?: string;
}

interface Props {
  /** The field name, for example "Passage of part 2". */
  label: string;
  /** The kind of record, for "+ New <word>": "passage", "version". */
  word: string;
  /** The words of the buttons and the search ("Find passage of part 2"). Default: the label in lower case, so each line of a list has its own names. */
  noun?: string;
  /** The key of the current choice, or null for none. */
  value: string | null;
  choices: readonly PickChoice[];
  onPick: (key: string | null) => void;
  /** What "none" means, shown in grey when nothing is picked. */
  emptyText: string;
  /** False when the field must have a value: no × "Clear …" button. */
  clearable?: boolean;
  /**
   * Makes "+ New <word>" the last option, with the typed text when there is some: the caller
   * makes the record in its own draft. A passage or a version is made on the work in the same draft.
   */
  onNew?: (typed: string) => void;
  /** What follows the line's controls: how sure, a cite mark, a hint. */
  after?: ReactNode;
  /** The search is open, with the cursor in it, when the line first shows: an "+ Add" button opened it. */
  startOpen?: boolean;
  /** The search closed with no pick (Escape): an "+ Add" button can take the line away. */
  onClose?: () => void;
}

const NEW_KEY = "\u0000new";

/** True when the typed text is part of the choice's words, folded as the record search folds a name. */
const holds = (choice: PickChoice, typed: string) => foldName(`${choice.label} ${choice.detail ?? ""}`).includes(foldName(typed));

/**
 * Pick one of a list the draft already holds, on the one picker line (HSA-513): the picked choice
 * with × to clear, "None" in grey, and "Find …" that opens the search in place. The whole list
 * shows as soon as the search opens; typing narrows it. "+ New <word>" is the last option where
 * the caller can make one. The record picker (`RecordPicker`) is the same line over a search of
 * the database.
 */
export function ChoicePicker({ label, word, noun, value, choices, onPick, emptyText, clearable = true, onNew, after, startOpen = false, onClose }: Props) {
  const id = useId();
  const named = noun ?? label.toLowerCase();
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null);
  // An "+ Add" button opened the line: the cursor goes into the search at once.
  useEffect(() => {
    if (startOpen) box.current?.querySelector<HTMLInputElement>("input[role=combobox]")?.focus();
  }, [startOpen]);
  const chosen = value === null ? null : (choices.find((choice) => choice.key === value)?.label ?? null);
  const typed = text.trim();
  const matches = typed === "" ? choices : choices.filter((choice) => holds(choice, typed));
  // A choice whose label is exactly the typed text already exists: no "+ New", as in `RecordPicker`.
  const exact = choices.some((choice) => sameName(choice.label, typed));
  const options: ComboOption[] = [
    ...matches.map((choice) => ({ key: choice.key, label: choice.label, detail: choice.detail })),
    ...(onNew && !exact ? [{ key: NEW_KEY, label: typed === "" ? `+ New ${word}` : `+ New ${word}: ${typed}` }] : []),
  ];
  function close(picked: boolean) {
    setOpen(false);
    setText("");
    if (!picked) onClose?.();
  }
  return (
    // Escape closes the line and clears what was typed.
    <div ref={box} className="min-w-0" onKeyDown={(event) => (event.key === "Escape" && open ? close(false) : undefined)}>
      <PickerLine
        label={label}
        word={named}
        chosen={chosen}
        emptyText={emptyText}
        onClear={value !== null && clearable ? () => onPick(null) : undefined}
        open={open}
        onOpenChange={(next) => (next ? setOpen(true) : close(false))}
        after={after}
        search={
          <>
            <label htmlFor={id} className="sr-only">
              Search {named}
            </label>
            <Combobox
              id={id}
              type="text"
              value={text}
              onValueChange={setText}
              options={options}
              listLabel={`Matching ${named}`}
              emptyText="No match."
              placeholder={`Search ${word}`}
              listWhenEmpty
              onSelect={(option) => {
                if (option.key === NEW_KEY) onNew?.(typed);
                else onPick(option.key);
                close(true);
              }}
              inputClassName={INPUT_CLASS}
            />
          </>
        }
      />
    </div>
  );
}
