"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useSuggestions, type ComboOption } from "@/components/ui/combobox";
import { useGoTo } from "@/components/ui/page-address";
import { SearchField } from "@/components/ui/search-field";
import { isSameSearchAgain, SETTLE_MS, trackSearch } from "@/lib/search-event";

interface Suggestions {
  date: { words: string; href: string; on: boolean } | null;
  items: { kindWord: string; label: string; href: string }[];
}

interface Row {
  kindWord: string;
  label: string;
  href: string;
}

/** What the header box says it accepts, before you type. */
export const SEARCH_PLACEHOLDER = "Search dates (YYYY-MM-DD), venues, bands, songs or people…";

/** The suggestions of the typed text: one request. */
async function fetchSuggestions(text: string, signal: AbortSignal): Promise<Suggestions[]> {
  const response = await fetch(`/api/search/suggest?q=${encodeURIComponent(text)}`, { signal });
  if (!response.ok) throw new Error("The suggestions did not load.");
  return [(await response.json()) as Suggestions];
}

/** The search box's props: the landmark's name, the homepage's large look, and the text it starts with. */
export interface SearchBoxProps {
  name?: string;
  large?: boolean;
  initial?: string;
  /** Set by the results page only: whether the searched text found anything. It records that search once. */
  result?: "found" | "none";
}

const keyOf = (row: Row) =>`${row.kindWord}-${row.href}-${row.label}`;

/**
 * The header search box: a wide pill with a search icon (round 3). It is a plain GET form to
 * `/search`, so Enter always works, with or without JavaScript. As you type, the suggestions of
 * the same search appear in the shared predictive drop-down (`Combobox`, HSA-406): the arrow keys,
 * Enter or a tap open one; Escape closes it.
 *
 * `name` names the search landmark, so two boxes on one page differ ("Site" in the header). With
 * `large`, the box is the homepage's tall one (HSA-387), with a Search button inside it on wider
 * screens (HSA-390); the search is the same. `initial` is the text the box starts with: the
 * results page shows the searched text (HSA-421).
 */
export function SearchBox({ name = "Site", large = false, initial = "", result }: SearchBoxProps = {}) {
  const id = useId();
  const goTo = useGoTo();
  const [text, setText] = useState(initial);
  // A box that starts with text asks for nothing until it has the focus (HSA-421).
  const [touched, setTouched] = useState(initial === "");
  const { items } = useSuggestions(touched ? text : "", fetchSuggestions);
  const found = items?.[0];
  const rows: Row[] | null = found ? [...(found.date ? [{ kindWord: "Date", label: `Shows ${found.date.on ? "on" : "in"} ${found.date.words}`, href: found.date.href }] : []), ...found.items] : null;
  const options: ComboOption[] | null = rows ? rows.map((row) => ({ key: keyOf(row), label: row.label, detail: row.kindWord })) : null;

  const noSuggestion = rows !== null && rows.length === 0;

  // The results page records its own search, once (HSA-54): when it opens, and not when its filter
  // row opens it again. Next.js keeps the box when only a filter changes, so the box remembers the words.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (opened.current === initial) return;
    opened.current = initial;
    if (result && !isSameSearchAgain(initial)) trackSearch({ words: initial, found: result === "found", how: "results" });
  }, [initial, result]);

  // A typed text with no suggestion that stays as it is for a pause counts as one search that found nothing.
  useEffect(() => {
    if (!touched || !noSuggestion || text === initial) return;
    const timer = setTimeout(() => trackSearch({ words: text, found: false, how: "typing" }), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [touched, noSuggestion, text, initial]);

  return (
    <form action="/search" method="get" role="search" aria-label={name} className="w-full" onFocus={() => setTouched(true)}>
      <SearchField
        id={id}
        text={text}
        setText={setText}
        options={options}
        listLabel="Suggestions"
        onSelect={(option) => {
          const row = rows?.find((r) => keyOf(r) === option.key);
          if (!row) return;
          // A row that leads to the results page (an event) is recorded there. A date may have no show, so its event does not say.
          if (!row.href.startsWith("/search?")) trackSearch({ words: text, found: row.href === found?.date?.href ? undefined : true, how: "suggestion" });
          goTo(row.href);
        }}
        placeholder={SEARCH_PLACEHOLDER}
        inputClassName={`w-full min-w-0 text-ellipsis rounded-full border border-tan bg-paper text-ink placeholder:text-muted [&::-webkit-search-cancel-button]:hidden ${
          large ? "h-14 pl-13 pr-12 text-base shadow-card sm:pr-40" : "h-10 pl-10 pr-10 text-small"
        }`}
        after={
          large ? (
            // The homepage's box has a Search button inside it on wider screens; on a phone, Enter searches.
            <button type="submit" className="absolute right-1.5 top-1.5 hidden h-11 rounded-full bg-gold-darker px-5 font-semibold text-paper hover:bg-ink sm:block">
              Search
            </button>
          ) : null
        }
        iconClassName={`text-muted ${large ? "left-5 top-4.5 size-5" : "left-4 top-3 size-4"}`}
        clearClassName={large ? "right-2 top-2.5 sm:right-30" : "right-2 top-0.5"}
      />
    </form>
  );
}
