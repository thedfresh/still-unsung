"use client";

import Link from "next/link";
import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ListFacts, ListHeader } from "@/components/ui/list/list-header";
import { PILL } from "@/components/ui/show/pill";
import { parsePeriod } from "@/lib/shows/period";
import type { LinkFilters } from "@/lib/shows/link-filters";
import { listTitle } from "@/lib/shows/list-title";
import type { BrowserFilter, ShowFlags } from "@/lib/shows/show-filters";
import { showListHeading, type ListHeading, type PeriodStep } from "./list-facts";

// The tinted header of the show list (HSA-670), kept in step with its pill row. The pills change
// the list and the address in the browser; the header is a separate island, so the pill row sends
// it each new heading (`useListHeader`). The heading goes through `window`, not a module: on
// the plain public server each island kind is a bundle of its own. A ‹ › step of the header goes
// back the same way (`STEP_EVENT`), so it filters in place too (HSA-672).

/** The event the pill row sends after each new heading. */
const HEADING_EVENT = "stillunsung:list-heading";
/** The event a ‹ › step of the header sends, with its period as address text. The pill row takes it. */
const STEP_EVENT = "stillunsung:list-step";

interface HeadingSlot {
  current: ListHeading | null;
}

/** The last heading the pill row sent; null while there is no pill row on the page. */
function slot(): HeadingSlot {
  const page = window as unknown as { stillUnsungListHeading?: HeadingSlot };
  page.stillUnsungListHeading ??= { current: null };
  return page.stillUnsungListHeading;
}

function send(heading: ListHeading | null): void {
  slot().current = heading;
  window.dispatchEvent(new Event(HEADING_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(HEADING_EVENT, onChange);
  return () => window.removeEventListener(HEADING_EVENT, onChange);
}

/** The heading the pill row sent, or null: none yet, or on the server. */
function useSentHeading(): ListHeading | null {
  return useSyncExternalStore(
    subscribe,
    () => slot().current,
    () => null,
  );
}

/**
 * The page's title and header follow a pill row's filter, by the server's rules: the tab's title
 * (`listTitle`, as the server's head) and the tinted header (`showListHeading`), sent after each
 * change. When the pill row leaves the page, the header goes back to what the server drew. A ‹ ›
 * step of the header changes the row's dates (`onFilter`), with the other filters kept.
 * `links` is the filters the server applied (HSA-674): both titles, the breadcrumb and the steps keep
 * them. It must not change between renders.
 */
export function useListHeader(flags: readonly ShowFlags[], links: LinkFilters, filter: BrowserFilter, onFilter: (next: BrowserFilter) => void): void {
  const title = listTitle(filter, links);
  useEffect(() => void (document.title = title), [title]);
  const text = useMemo(() => JSON.stringify(showListHeading(flags, filter, links)), [flags, filter, links]);
  useEffect(() => send(JSON.parse(text) as ListHeading), [text]);
  useEffect(() => () => send(null), []);
  useEffect(() => {
    const onStep = (event: Event) => {
      const dates = parsePeriod(String((event as CustomEvent<string>).detail));
      if (!dates) return;
      event.preventDefault();
      onFilter({ ...filter, dates, on: null });
    };
    window.addEventListener(STEP_EVENT, onStep);
    return () => window.removeEventListener(STEP_EVENT, onStep);
  }, [filter, onFilter]);
}

/** True when a pill row took the step and filters in place; false with none on the page. */
function stepInPlace(step: PeriodStep): boolean {
  return !window.dispatchEvent(new CustomEvent(STEP_EVENT, { detail: step.period, cancelable: true }));
}

const STEP = `${PILL} border-tan bg-paper text-ink hover:border-gold-darker`;

/**
 * One ‹ or › step, or nothing at the first or last period. A click filters in place when the page
 * has a pill row; the link is for no script, a new tab, and a page with none.
 */
function Step({ step, rel }: { step: PeriodStep | null; rel: "prev" | "next" }) {
  if (!step) return null;
  const before = rel === "prev";
  return (
    <Link
      href={step.href}
      prefetch={false}
      rel={rel}
      scroll={false}
      aria-label={`${before ? "Before" : "After"}: ${step.words}`}
      className={STEP}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        if (stepInPlace(step)) event.preventDefault();
      }}
    >
      {before && <span aria-hidden="true">‹</span>}
      {step.words}
      {!before && <span aria-hidden="true">›</span>}
    </Link>
  );
}

/**
 * The breadcrumb of a filtered Shows page (HSA-681): its steps ("Shows ›") in the title's row,
 * before the title, which names the filters. The last step is for a screen reader only. None with
 * no filter.
 */
export function ListCrumbs({ heading }: { heading: ListHeading }) {
  return heading.steps.length > 0 ? <Breadcrumbs steps={heading.steps} current={heading.crumb ?? heading.name} tinted hideCurrent /> : null;
}

/**
 * The steps beside the title (HSA-672, HSA-681): for a single year, month or day, the period before
 * and after ("‹ 1977", "1979 ›"). None for any other filter.
 */
export function ListSteps({ heading }: { heading: ListHeading }) {
  if (!heading.around) return null;
  return (
    <span className="flex gap-2">
      <Step step={heading.around.before} rel="prev" />
      <Step step={heading.around.after} rel="next" />
    </span>
  );
}

/**
 * The show list's one-row header (`ListHeader`): the breadcrumb (`ListCrumbs`), the title, the
 * steps (`ListSteps`) and the key facts of `heading`, which the server works out from the address.
 * After the pill row sends a heading, the header draws that one. On Next.js, `title`, `before`,
 * `after` and `facts` are the parts that stream; the plain server gives none.
 */
export function ListHero({ heading, title, before, after, facts }: { heading: ListHeading; title?: ReactNode; before?: ReactNode; after?: ReactNode; facts?: ReactNode }) {
  const sent = useSentHeading();
  const shown = sent ?? heading;
  const streamed = sent === null;
  return (
    <ListHeader
      theme={shown.theme}
      name={shown.name}
      title={streamed ? title : undefined}
      before={streamed && before !== undefined ? before : <ListCrumbs heading={shown} />}
      after={streamed && after !== undefined ? after : <ListSteps heading={shown} />}
      facts={streamed && facts !== undefined ? facts : <ListFacts tiles={shown.tiles} />}
    />
  );
}
