"use client";

import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import { DeletedLine } from "@/components/admin/deleted-line";
import { ButtonLink, TextLink } from "@/components/admin/ui/components";
import { IconAction } from "@/components/admin/ui/icon-action";
import { FIELD_CLASS, INPUT_CLASS, LABEL_CLASS } from "@/components/admin/ui/styles";
import { SEARCH_MAX } from "@/lib/lists/instant";
import type { IndexTag } from "@/lib/data/wording/review";

type DeletedLineProps = ComponentProps<typeof DeletedLine>;

/**
 * The parts that every admin index shares (HSA-502): the top line, the tags and the scroll back to
 * the record last opened. Every index draws its rows on the grid (`index-grid.tsx`) with the filter
 * chips (`filter-chips.tsx`) (HSA-530 to HSA-532).
 */

/** The Public filter's choices on every index: every record, or only those the public may not see. */
export const PUBLIC_OPTIONS = [
  { value: "", label: "Public and not public" },
  { value: "1", label: "Not public only" },
] as const;

/** The tint of a chip in force that picks a kind, a role or a status: the facts sand. */
export const FACTS_TINT = "border-kind-facts bg-kind-facts-tint text-kind-facts";

/**
 * The top of an index: the line of a delete just made, then the filter bar along the top with
 * "+ New" first. `children` is the search form of the index.
 */
export function IndexTop({ deleted, newHref, newLabel, children }: { deleted: DeletedLineProps | null | undefined; newHref: string; newLabel: string; children: ReactNode }) {
  return (
    <>
      {deleted ? <DeletedLine {...deleted} /> : null}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <ButtonLink href={newHref} variant="primary">
          {newLabel}
        </ButtonLink>
        {children}
      </div>
    </>
  );
}

/** The × inside a search box that holds text: it empties the box (HSA-548). The caller keeps the focus in the box. */
export function ClearSearch({ onClear, className = "" }: { onClear: () => void; className?: string }) {
  return <IconAction icon="remove" words="Clear search" onClick={onClear} className={className} />;
}

/**
 * The search box of an index grid (HSA-548): it filters the grid as you type, in the browser. The ×
 * inside the box and Escape empty it; the focus stays in the box.
 */
export function GridSearch({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onChange("");
    input.current?.focus();
  };
  return (
    <div role="search" aria-label={label} className={`${FIELD_CLASS} flex-[1_1_18rem]`}>
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      <span className="relative flex items-center">
        <input
          id={id}
          ref={input}
          type="search"
          value={value}
          maxLength={SEARCH_MAX}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || value === "") return;
            event.preventDefault();
            clear();
          }}
          className={`${INPUT_CLASS} min-w-0 flex-1 pr-10 [&::-webkit-search-cancel-button]:hidden`}
        />
        {value !== "" ? <ClearSearch onClear={clear} className="absolute right-1.5" /> : null}
      </span>
    </div>
  );
}

/** The body of an index while its list read runs: the line of a failed read, "Loading…", then the rows. */
export function IndexRead<T>({ data, failed, children }: { data: T | null; failed: boolean; children: (data: T) => ReactNode }) {
  return (
    <>
      {failed ? <p role="alert">The list did not load. Reload the page.</p> : null}
      {data === null ? <p role="status">Loading…</p> : children(data)}
    </>
  );
}

/** The line of a catalogue index with no match: the search can make the record instead (HSA-401). */
export function NoMatchLine({ base, q, singular, newWord }: { base: string; q: string; singular: string; newWord: string }) {
  return (
    <p>
      No {singular} matches.{" "}
      <TextLink href={`${base}?new=1${q ? `&name=${encodeURIComponent(q)}` : ""}`}>Make it as a new {newWord} instead</TextLink>
    </p>
  );
}

const TONE: Record<IndexTag["tone"], string> = {
  doubt: "border-doubt bg-doubt-tint text-doubt",
  notpublic: "border-notpublic bg-notpublic-tint text-notpublic",
};

/**
 * The tags of a row: what differs from the usual record, in words and in its state colour. With
 * `fit`, the tags stay on one line in the room they get: each tag shrinks and ends in "…", and
 * keeps its full words in its title (the Shows grid, HSA-530).
 */
export function IndexTags({ tags, fit = false }: { tags: readonly IndexTag[]; fit?: boolean }) {
  if (tags.length === 0) return null;
  return (
    <span className={fit ? "flex min-w-0 gap-1 overflow-hidden" : "flex flex-wrap gap-1"}>
      {tags.map((tag) => (
        <span key={tag.word} title={fit ? tag.word : undefined} className={`rounded-pill border px-2 text-small font-semibold ${fit ? "min-w-0 truncate" : ""} ${TONE[tag.tone]}`}>
          {tag.word}
        </span>
      ))}
    </span>
  );
}

/**
 * Scroll to the row of the record last opened (`at` in the address) once the rows are in, and put
 * the keyboard on its link. Once for each `at`: a later read of the list does not move the scroll.
 */
export function useScrollToRow(at: number | null, ready: boolean): void {
  const done = useRef<number | null>(null);
  useEffect(() => {
    if (!ready || at === null || done.current === at) return;
    const row = document.getElementById(`row-${at}`);
    if (!row) return;
    done.current = at;
    row.scrollIntoView({ block: "center" });
    row.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
  }, [at, ready]);
}
