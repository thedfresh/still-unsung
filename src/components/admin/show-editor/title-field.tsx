"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { searchWorkSuggestionsAction } from "@/app/admin/picker-action";
import { altMoveStep } from "@/components/admin/ui/alt-move";
import { HINT_CLASS } from "@/components/admin/ui/styles";
import { useSuggestions } from "@/components/ui/combobox";
import type { WorkSuggestion } from "@/lib/data/work-suggestions";
import type { DraftDoc, DraftSegment } from "@/lib/shows/draft";
import { stepRow } from "@/lib/shows/draft-moves";
import { advance, insertAbove, pickIfTyped, removeBlankRow, rowBefore, setSegue, typeTitle } from "@/lib/shows/draft-rows";
import { rowState, titleText } from "@/lib/shows/setlist-row";
import { useEditor } from "./editor-context";

/** The title box on the row's one line: 28 px tall, so a closed row is 36 px (HSA-349). */
const TITLE_INPUT =
  "h-7 w-full min-w-0 rounded-control border border-line bg-paper px-2 text-base font-semibold text-ink placeholder:font-normal placeholder:text-muted group-hover/row:border-muted focus-visible:border-ink disabled:cursor-not-allowed disabled:bg-surface disabled:text-muted";

/** The title field id of a row, so a key press can move the focus to it. */
export const titleId = (segmentKey: string) => `title-${segmentKey}`;
/** The id of the first choice under a title that is not in the catalogue. */
export const newWorkButtonId = (segmentKey: string) => `new-work-${segmentKey}`;

interface Answer {
  text: string;
  list: WorkSuggestion[];
}

const ask = async (q: string): Promise<WorkSuggestion[]> => {
  const result = await searchWorkSuggestionsAction({ q });
  return result.ok ? result.data : [];
};

/**
 * The work suggestions for the text of a title field. The fetching, the wait and the drop of a
 * stale answer are the shared `useSuggestions` (HSA-421). `ensure` gives the answer for a text
 * now, asking again when the one held is for other text.
 */
function useWorkSuggestions(text: string, enabled: boolean) {
  const held = useRef<Answer>({ text: "", list: [] });
  const { items } = useSuggestions(enabled ? text : "", async (q) => {
    const list = await ask(q);
    held.current = { text: q, list };
    return list;
  });
  const ensure = async (q: string) => {
    if (held.current.text === q) return held.current.list;
    const list = await ask(q);
    held.current = { text: q, list };
    return list;
  };
  return { list: enabled ? (items ?? []) : [], ensure };
}

interface Props {
  setKey: string;
  segment: DraftSegment;
  /** The accessible name of the segment, for example "segment 3". */
  name: string;
}

/**
 * The title field of a setlist row, with up to six suggestions from the catalogue. Keys: ↑ ↓ move
 * through the suggestions; Enter picks and goes to the next row; ">" does the same and marks a
 * segue; Alt+↑ and Alt+↓ move the row; Shift+Enter adds a row above; Backspace in an empty new row removes it; Escape closes
 * the suggestions. Leaving a title that is exactly a name of a work picks that work.
 *
 * It is not on the picker line (HSA-513): it is the setlist's typing field, where a title may stay
 * text or become a new work, and its keys enter a whole setlist. The opened row's "Work" is the
 * picker line. The setlist rebuild (HSA-503) decides this field.
 */
export function TitleField({ setKey, segment, name }: Props) {
  const { update, focus, pending } = useEditor();
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const state = rowState(segment);
  const typing = state === "blank" || state === "unresolved";
  const text = titleText(segment);
  const [focused, setFocused] = useState(false);
  const [closed, setClosed] = useState(false);
  const [active, setActive] = useState(0);
  const { list, ensure } = useWorkSuggestions(text, typing && focused);
  const open = typing && focused && !closed && list.length > 0;

  // Take the focus when a key press asked for this row.
  useEffect(() => {
    if (focus.take(segment.key)) input.current?.focus();
  });

  /** Change the draft and ask for the focus to go to a row. */
  const go = (change: (doc: DraftDoc) => { doc: DraftDoc; focusKey: string | null }) =>
    update((d) => {
      const next = change(d);
      focus.request(next.focusKey);
      return next.doc;
    });

  /** Pick the highlighted suggestion (if the field holds typed text) and go to the next row. */
  async function accept(segue: boolean) {
    const typed = segment.typed;
    if (state === "blank" && (typed ?? "").trim() === "") return; // An empty new row has nothing to accept.
    let choice: WorkSuggestion | undefined;
    if (typing && typed !== undefined && typed.trim() !== "") {
      const answers = await ensure(typed);
      choice = answers[Math.min(active, answers.length - 1)];
      if (!choice) {
        // Not in the catalogue: the New work choice comes next, so the focus goes there.
        if (segue) update((d) => setSegue(d, setKey, segment.key, true));
        document.getElementById(newWorkButtonId(segment.key))?.focus();
        return;
      }
    }
    setClosed(false);
    setActive(0);
    go((d) => {
      const picked = choice ? pickIfTyped(d, setKey, segment.key, segment.typed ?? "", choice, segue) : segue ? setSegue(d, setKey, segment.key, true) : d;
      return advance(picked, setKey, segment.key);
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || pending) return;
    const { key } = event;
    const step = altMoveStep(event);
    if (step !== null) {
      // Move the row one place, across a setbreak at the end of a set. The field keeps the focus.
      event.preventDefault();
      go((d) => ({ doc: stepRow(d, segment.key, step), focusKey: segment.key }));
    } else if (key === "Enter" && event.shiftKey) {
      event.preventDefault();
      go((d) => insertAbove(d, setKey, segment.key));
    } else if (key === "Enter" || key === ">") {
      event.preventDefault();
      void accept(key === ">");
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      if (list.length === 0) return;
      event.preventDefault();
      setClosed(false);
      setActive((i) => Math.max(0, Math.min(list.length - 1, i + (key === "ArrowDown" ? 1 : -1))));
    } else if (key === "Escape" && open) {
      event.preventDefault();
      setClosed(true);
    } else if (key === "Backspace" && state === "blank" && text === "") {
      event.preventDefault();
      go((d) => ({ doc: removeBlankRow(d, setKey, segment.key), focusKey: rowBefore(d, setKey, segment.key) }));
    }
  }

  async function onBlur() {
    setFocused(false);
    const typed = segment.typed;
    if (state !== "unresolved" || typed === undefined) return;
    const exact = (await ensure(typed)).find((s) => s.exact);
    if (exact) update((d) => pickIfTyped(d, setKey, segment.key, typed, exact));
  }

  return (
    // The box keeps room for its whole text (about 0.7 ch a letter, plus its padding). A row whose chips leave less room wraps them to a second line: the chips can drop, the title is never cut (HSA-451).
    // Its basis is 160 px, so a short title, ↑ and ↓ (44 px each, HSA-528) share one line in the 420 px column.
    <div className="relative min-w-0 flex-1 basis-40" style={{ minWidth: `min(100%, calc(${text.length * 0.7}ch + 1.25rem))` }}>
      <input
        ref={input}
        id={titleId(segment.key)}
        role="combobox"
        aria-label={`Title of ${name}`}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        value={text}
        maxLength={100}
        disabled={pending}
        placeholder="Title"
        className={TITLE_INPUT}
        onFocus={() => setFocused(true)}
        onBlur={() => void onBlur()}
        onChange={(event) => {
          setClosed(false);
          setActive(0);
          update((d) => typeTitle(d, setKey, segment.key, event.target.value));
        }}
        onKeyDown={onKeyDown}
      />
      {open ? <SuggestionList id={listId} name={name} list={list} active={active} onPick={(work) => update((d) => pickIfTyped(d, setKey, segment.key, segment.typed ?? "", work))} /> : null}
    </div>
  );
}

interface ListProps {
  id: string;
  name: string;
  list: WorkSuggestion[];
  active: number;
  onPick: (work: WorkSuggestion) => void;
}

/** The suggestions under a title field. A click picks one without taking the focus from the field. */
function SuggestionList({ id, name, list, active, onPick }: ListProps) {
  return (
    <ul id={id} role="listbox" aria-label={`Works for ${name}`} className="absolute inset-x-0 z-20 mt-1 flex flex-col rounded-control border-2 border-ink bg-paper shadow-card">
      {list.map((work, index) => (
        <li
          key={work.id}
          id={`${id}-${index}`}
          role="option"
          aria-selected={index === active}
          className={`min-h-11 cursor-pointer px-3 py-2 ${index === active ? "bg-surface font-semibold" : ""}`}
          onMouseDown={(event) => {
            event.preventDefault();
            onPick(work);
          }}
        >
          <span>{work.listLabel}</span>
          {work.hint ? <span className={`block ${HINT_CLASS}`}>{work.hint}</span> : null}
        </li>
      ))}
    </ul>
  );
}
