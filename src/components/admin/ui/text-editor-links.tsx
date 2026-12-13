"use client";

import { useEffect, useRef, useState } from "react";
import { linkSuggestionsAction, unmatchedLinksAction } from "@/app/admin/picker-action";
import { useSuggestions } from "@/components/ui/combobox";
import { LINK_KIND_WORDS, type LinkKind } from "@/lib/records/wikilink-text";
import { HINT_CLASS } from "./styles";

/** The wait after the last key before the links are checked, in ms. A paste is checked at once. */
const CHECK_WAIT_MS = 600;

/** What an editor may offer as "+ New <kind>": the kinds the draft can make, and the link of the new record. */
export interface MakeNew {
  kinds: readonly Exclude<LinkKind, "show">[];
  /** Makes the record named `name` in the draft and answers its wikilink, or null when it cannot. */
  make: (kind: Exclude<LinkKind, "show">, name: string) => string | null;
}

/** One option of the suggestions. A "+ New" option has a key that starts with `new-` and no link. */
export interface LinkRow {
  key: string;
  label: string;
  detail?: string;
  link: string;
}

/**
 * The wikilinks of a text that match no record, as the public page reads them. Asked after a pause
 * (at once after `paste()`), so the list is there before a save. An answer for older text lists
 * only the links that are in the text now.
 */
export function useUnmatchedLinks(value: string, on: boolean): { unmatched: string[]; paste: () => void } {
  const [checked, setChecked] = useState<string[]>([]);
  const pasted = useRef(false);
  useEffect(() => {
    if (!on || !value.includes("[[")) return;
    const wait = pasted.current ? 0 : CHECK_WAIT_MS;
    pasted.current = false;
    const timer = setTimeout(() => {
      unmatchedLinksAction({ text: value })
        .then((result) => result.ok && setChecked(result.data))
        .catch(() => undefined);
    }, wait);
    return () => clearTimeout(timer);
  }, [value, on]);
  return {
    unmatched: on ? checked.filter((raw) => value.includes(raw)) : [],
    paste: () => {
      pasted.current = true;
    },
  };
}

/** The suggestions for the words typed after `[[`: the records by name, then "+ New <kind>" where the draft can make one. */
export function useLinkRows(typed: string, makeNew: MakeNew | undefined): { rows: LinkRow[] | null; empty: boolean; problem: string | null } {
  const { items, problem } = useSuggestions(typed, async (q) => {
    const result = await linkSuggestionsAction({ q });
    if (!result.ok) throw new Error(result.error.message);
    return result.data;
  });
  const news: LinkRow[] = makeNew && typed.trim() !== "" ? makeNew.kinds.map((kind) => ({ key: `new-${kind}`, label: `+ New ${LINK_KIND_WORDS[kind]}: ${typed.trim()}`, link: "" })) : [];
  const rows = items ? [...items.map((item) => ({ key: item.key, label: item.label, detail: item.detail ?? undefined, link: item.link })), ...news] : null;
  return { rows, empty: items !== null && rows !== null && rows.length === 0, problem };
}

/** The list of suggestions under the box. A press keeps the focus in the box, so the caret stays. */
export function SuggestionList({ id, rows, current, onPick }: { id: string; rows: LinkRow[]; current: number; onPick: (row: LinkRow) => void }) {
  return (
    <ul id={id} role="listbox" aria-label="Records to link" className="z-20 flex max-h-72 flex-col overflow-y-auto rounded-card border-2 border-ink bg-paper text-base font-normal shadow-raised">
      {rows.map((row, index) => (
        <li
          key={row.key}
          id={`${id}-${index}`}
          role="option"
          aria-selected={index === current}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onPick(row)}
          className={`flex min-h-11 cursor-pointer flex-col justify-center px-3 py-1 ${index === current ? "bg-surface" : ""}`}
        >
          <span>{row.label}</span>
          {row.detail ? <span className={HINT_CLASS}>{row.detail}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** The line under the box that lists each wikilink matching no record, with a button that selects it in the text. */
export function UnmatchedList({ links, onFind }: { links: string[]; onFind: (raw: string) => void }) {
  if (links.length === 0) return null;
  return (
    <div role="status" className="flex flex-col gap-1 rounded-card border-2 border-doubt bg-doubt-tint p-3 text-small">
      <p className="font-semibold">
        {links.length === 1 ? "One link matches no record." : `${links.length} links match no record.`} The public page shows each as plain words.
      </p>
      <ul className="flex flex-col gap-1">
        {links.map((raw) => (
          <li key={raw} className="flex flex-wrap items-center gap-2">
            <code className="break-all">{raw}</code>
            <button type="button" className="min-h-11 px-2 underline" aria-label={`Fix it: ${raw}`} onClick={() => onFind(raw)}>
              Fix it
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
