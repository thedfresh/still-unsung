"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { listHref } from "@/components/admin/list-controls";
import { FIELD_CLASS, INPUT_CLASS, LABEL_CLASS } from "@/components/admin/ui/styles";
import { IconAction } from "@/components/admin/ui/icon-action";
import { useLiveForm } from "@/components/ui/list/live-form";

interface SearchProps {
  /** The page path, for example "/admin/works". */
  action: string;
  /** The key that keeps the last search, when `action` is not the list's own path (a record open beside the list, HSA-435). */
  storeAs?: string;
  label: string;
  q: string;
  sort: string;
  /** The sort the address leaves out. */
  defaultSort: string;
  sortOptions: ReadonlyArray<{ value: string; label: string }>;
  /** An extra choice, such as the kind of place to list. `defaultValue` is the choice the address leaves out. */
  filter?: {
    name: string;
    label: string;
    value: string;
    defaultValue: string;
    options: ReadonlyArray<{ value: string; label: string }>;
  };
  /** Filters of the page that the form sends again, so a search keeps them (HSA-186), for example `place`. */
  hidden?: Record<string, string>;
  /**
   * Params of the page beside the list that a search keeps in the address but never stores: a record's
   * own query (`?show=…&row=…`, `?new=1`). Restoring them with the list's search would open the wrong page (HSA-435).
   */
  carry?: Record<string, string>;
  /** More choices, each under its own name in the address; the empty value is left out (HSA-404: the show list's public mark and status). */
  choices?: ReadonlyArray<{ name: string; label: string; value: string; options: ReadonlyArray<{ value: string; label: string }> }>;
}

/** One labelled select of the form. A choice applies at once. */
function Choice({ name, label, value, options }: { name: string; label: string; value: string; options: ReadonlyArray<{ value: string; label: string }> }) {
  return (
    <label className={FIELD_CLASS}>
      <span className={LABEL_CLASS}>{label}</span>
      <select name={name} defaultValue={value} className={INPUT_CLASS}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Where a list's last search is kept for the browser session (HSA-406). */
const storeKey = (action: string) => `admin-list:${action}`;

/** The search box with its × that clears the search. The box mounts again when the address changes by another way. */
function QueryBox({ label, q, onClear }: { label: string; q: string; onClear: (form: HTMLFormElement) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [filled, setFilled] = useState(q !== "");
  return (
    <div className={`${FIELD_CLASS} flex-[1_1_18rem]`}>
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      <span className="flex items-center gap-1">
        <input
          id={id}
          ref={input}
          name="q"
          type="search"
          defaultValue={q}
          maxLength={100}
          autoComplete="off"
          className={`${INPUT_CLASS} min-w-0 flex-1 [&::-webkit-search-cancel-button]:hidden`}
          onChange={(event) => setFilled(event.target.value !== "")}
        />
        {filled ? (
          <IconAction
            icon="remove"
            words="Clear search"
            onClick={() => {
              if (input.current) input.current.value = "";
              setFilled(false);
              input.current?.focus();
              if (input.current?.form) onClear(input.current.form);
            }}
          />
        ) : null}
      </span>
    </div>
  );
}

/**
 * The search box and the choices of a list page. The list filters as the user types, and a choice applies
 * at once. Every choice stays in the address. Without scripts it is a plain GET form: Enter submits it,
 * and a Search button appears.
 *
 * The last search and choices are kept for the browser session, per list (HSA-406). Coming back to the
 * list by its link, with no search in the address, puts them back in the address. The box always shows
 * what the address, and so the list, holds. The × clears the search.
 */
export function SearchForm({ action, storeAs = action, label, q, sort, defaultSort, sortOptions, filter, hidden, carry, choices = [] }: SearchProps) {
  const router = useRouter();
  const query = useSearchParams().toString();
  const live = useLiveForm(
    (data) => {
      const text = (name: string) => String(data.get(name) ?? "");
      return listHref(
        action,
        { q: text("q").trim(), sort: text("sort") || defaultSort, type: filter ? text(filter.name) : undefined, page: 1 },
        defaultSort,
        filter?.defaultValue ?? "",
        { ...hidden, ...carry, ...Object.fromEntries(choices.map((choice) => [choice.name, text(choice.name)]).filter(([, value]) => value !== "")) },
      );
    },
    (href) => {
      const kept = new URLSearchParams(href.includes("?") ? href.slice(href.indexOf("?") + 1) : "");
      for (const name of Object.keys(carry ?? {})) kept.delete(name);
      const saved = kept.toString();
      try {
        if (saved) sessionStorage.setItem(storeKey(storeAs), saved);
        else sessionStorage.removeItem(storeKey(storeAs));
      } catch {
        // Storage is off: the list still works, it only forgets.
      }
    },
  );

  // Back on the list with an empty address: put the last search back in it.
  useEffect(() => {
    if (query !== "") return;
    try {
      const saved = sessionStorage.getItem(storeKey(storeAs));
      if (saved) router.replace(`${action}?${saved}`, { scroll: false });
    } catch {
      // Storage is off: nothing to restore.
    }
  }, [action, storeAs, query, router]);

  return (
    <form
      key={live.key}
      method="get"
      action={action}
      role="search"
      // The filter bar along the top of a full-width index (HSA-502): the boxes on one wrapping line.
      className="flex flex-1 flex-wrap items-end gap-3"
      onChange={live.onChange}
      onSubmit={live.onSubmit}
      aria-busy={live.pending || undefined}
    >
      {Object.entries({ ...hidden, ...carry }).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <QueryBox label={label} q={q} onClear={live.apply} />
      {filter ? <Choice name={filter.name} label={filter.label} value={filter.value} options={filter.options} /> : null}
      {choices.map((choice) => (
        <Choice key={choice.name} {...choice} />
      ))}
      <Choice name="sort" label="Sort by" value={sort} options={sortOptions} />
      <noscript>
        <button type="submit" className="self-start">
          Search
        </button>
      </noscript>
    </form>
  );
}
