"use client";

import Link from "next/link";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { DeletedLine } from "@/components/admin/deleted-line";
import { ButtonLink } from "@/components/admin/ui/components";
import type { IndexTag } from "@/lib/data/wording/review";

type DeletedLineProps = ComponentProps<typeof DeletedLine>;

/**
 * The parts that every admin index shares (HSA-502): the one-line row, its tags, the chips of a
 * filter and the scroll back to the record last opened.
 */

/** The Public filter's choices on every index: every record, or only those the public may not see. */
export const PUBLIC_OPTIONS = [
  { value: "", label: "Public and not public" },
  { value: "1", label: "Not public only" },
] as const;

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

/** A row of an index: one line of at least 48 px, with the band stripe when the page gives one. */
export const INDEX_ROW_CLASS = "flex min-h-12 min-w-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-paper px-3 py-1.5";

/** The name of a row: the link that opens the record. */
export const INDEX_LINK_CLASS = "inline-flex min-h-11 items-center font-semibold text-gold-darker underline underline-offset-2 hover:text-ink";

const TONE: Record<IndexTag["tone"], string> = {
  doubt: "border-doubt bg-doubt-tint text-doubt",
  notpublic: "border-notpublic bg-notpublic-tint text-notpublic",
};

/** The tags of a row: what differs from the usual record, in words and in its state colour. */
export function IndexTags({ tags }: { tags: readonly IndexTag[] }) {
  if (tags.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <span key={tag.word} className={`rounded-pill border px-2 text-small font-semibold ${TONE[tag.tone]}`}>
          {tag.word}
        </span>
      ))}
    </span>
  );
}

/** One row of an index. `id` lets "Back to <list>" scroll to it. */
export function IndexRow({ id, current, stripe = "", children }: { id: number; current: boolean; stripe?: string; children: ReactNode }) {
  return (
    <li id={`row-${id}`} data-current={current || undefined} className={`${INDEX_ROW_CLASS} ${stripe} ${current ? "outline outline-2 -outline-offset-2 outline-ink" : ""}`}>
      {children}
    </li>
  );
}

/** A line of filter chips: each a link, the one in force marked. Every chip is a 44 px target. */
export function ChipLinks({ label, chips }: { label: string; chips: ReadonlyArray<{ key: string; label: string; href: string; current: boolean }> }) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center gap-2">
        {chips.map((chip) => (
          <li key={chip.key}>
            <Link
              href={chip.href}
              aria-current={chip.current ? "true" : undefined}
              className={`inline-flex min-h-11 items-center rounded-pill border-2 px-3 text-small font-semibold no-underline ${chip.current ? "border-ink bg-ink text-paper" : "border-line bg-paper text-body hover:border-ink"}`}
            >
              {chip.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A line of short links, such as the years: the one in force is marked. Each is at least 24 px. */
export function ShortLinks({ label, links }: { label: string; links: ReadonlyArray<{ key: string; label: string; href: string; current: boolean }> }) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small">
        {links.map((link) => (
          <li key={link.key}>
            <Link
              href={link.href}
              aria-current={link.current ? "true" : undefined}
              className={`inline-flex min-h-6 min-w-6 items-center justify-center px-1 underline-offset-2 ${link.current ? "rounded-control bg-ink font-semibold text-paper no-underline" : "text-body underline hover:text-gold-darker"}`}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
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
