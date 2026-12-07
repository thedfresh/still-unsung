"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Combobox, useSuggestions, type ComboOption } from "@/components/ui/combobox";

interface Suggestions {
  date: { words: string; href: string } | null;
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

const keyOf = (row: Row) => `${row.kindWord}-${row.href}-${row.label}`;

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
export function SearchBox({ name = "Site", large = false, initial = "" }: { name?: string; large?: boolean; initial?: string } = {}) {
  const id = useId();
  const router = useRouter();
  const [text, setText] = useState(initial);
  // A box that starts with text asks for nothing until it has the focus (HSA-421).
  const [touched, setTouched] = useState(initial === "");
  const { items } = useSuggestions(touched ? text : "", fetchSuggestions);
  const found = items?.[0];
  const rows: Row[] | null = found ? [...(found.date ? [{ kindWord: "Date", label: `Shows in ${found.date.words}`, href: found.date.href }] : []), ...found.items] : null;
  const options: ComboOption[] | null = rows ? rows.map((row) => ({ key: keyOf(row), label: row.label, detail: row.kindWord })) : null;

  return (
    <form action="/search" method="get" role="search" aria-label={name} className="w-full" onFocus={() => setTouched(true)}>
      <label htmlFor={id} className="sr-only">
        Search the archive
      </label>
      <Combobox
        id={id}
        name="q"
        value={text}
        onValueChange={setText}
        options={options}
        listLabel="Suggestions"
        onSelect={(option) => {
          const row = rows?.find((r) => keyOf(r) === option.key);
          if (row) router.push(row.href);
        }}
        placeholder={SEARCH_PLACEHOLDER}
        inputClassName={`w-full min-w-0 text-ellipsis rounded-full border border-tan bg-paper text-ink placeholder:text-muted ${
          large ? "h-14 pl-13 pr-5 text-base shadow-card sm:pr-30" : "h-10 pl-10 pr-4 text-small"
        }`}
        after={
          large ? (
            // The homepage's box has a Search button inside it on wider screens; on a phone, Enter searches.
            <button type="submit" className="absolute right-1.5 top-1.5 hidden h-11 rounded-full bg-gold-darker px-5 font-semibold text-paper hover:bg-ink sm:block">
              Search
            </button>
          ) : null
        }
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className={`pointer-events-none absolute text-muted ${large ? "left-5 top-4.5 size-5" : "left-4 top-3 size-4"}`} fill="none" stroke="currentColor">
          <circle cx="11" cy="11" r="7" strokeWidth="2" />
          <path d="M20 20l-4-4" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </Combobox>
    </form>
  );
}
