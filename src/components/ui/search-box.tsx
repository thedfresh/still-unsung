"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

interface Suggestions {
  date: { words: string; href: string } | null;
  items: { kindWord: string; label: string; href: string }[];
}

/** Wait this long after the last key before asking for suggestions. */
const WAIT_MS = 150;

/** What the header box says it accepts, before you type. */
export const SEARCH_PLACEHOLDER = "Search dates (YYYY-MM-DD), venues, bands, songs or people…";

/**
 * The header search box: a wide pill with a search icon (round 3). It is a plain GET form to
 * `/search`, so Enter always works, with or without JavaScript. As you type, the suggestions of
 * the same search appear in a list of links under the box. The list is ordinary links, in the tab
 * order; Escape closes it.
 */
export function SearchBox() {
  const id = useId();
  const [text, setText] = useState("");
  const [shown, setShown] = useState<Suggestions | null>(null);
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (text.trim() === "") return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search/suggest?q=${encodeURIComponent(text)}`, { signal: controller.signal })
        .then((response) => (response.ok ? (response.json() as Promise<Suggestions>) : null))
        .then((result) => {
          if (result) setShown(result);
        })
        .catch(() => {});
    }, WAIT_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  const list = text.trim() !== "" && open && shown ? shown : null;
  const rows = list ? [...(list.date ? [{ kindWord: "Date", label: `Shows in ${list.date.words}`, href: list.date.href }] : []), ...list.items] : [];

  return (
    <form
      ref={form}
      action="/search"
      method="get"
      role="search"
      aria-label="Site"
      className="relative w-full"
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
      onBlur={(event) => {
        if (!form.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={id} className="sr-only">
        Search the archive
      </label>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-4 top-3 size-4 text-muted" fill="none" stroke="currentColor">
        <circle cx="11" cy="11" r="7" strokeWidth="2" />
        <path d="M20 20l-4-4" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <input
        id={id}
        type="search"
        name="q"
        value={text}
        maxLength={100}
        autoComplete="off"
        placeholder={SEARCH_PLACEHOLDER}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        className="h-10 w-full min-w-0 text-ellipsis rounded-full border border-tan bg-paper pl-10 pr-4 text-small text-ink placeholder:text-muted"
      />
      {rows.length > 0 && (
        <ul aria-label="Suggestions" className="absolute left-0 right-0 top-full z-10 mt-1 flex flex-col rounded-card border border-line bg-paper p-1 shadow-raised">
          {rows.map((row) => (
            <li key={`${row.kindWord}-${row.href}-${row.label}`}>
              <Link href={row.href} onClick={() => setOpen(false)} className="flex min-h-11 items-center justify-between gap-3 px-2 text-small text-ink hover:text-gold-darker">
                <span>{row.label}</span>
                <span className="text-body">{row.kindWord}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
