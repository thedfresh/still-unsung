"use client";

import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { EmptyCrumbs, PageHero } from "@/components/ui/record/page-hero";
import { listTitle, type BrowserFilter, type ShowFlags } from "@/lib/shows/show-filters";
import type { YearSpan } from "@/lib/validation/show-list";
import { showListHeading, type ListHeading } from "./list-facts";

// The tinted header of the show list (HSA-670), kept in step with its pill row. The pills change
// the list and the address in the browser; the header is a separate island, so the pill row sends
// it each new heading (`useListHeader`). The heading goes through `window`, not a module: on
// the plain public server each island kind is a bundle of its own.

/** The event the pill row sends after each new heading. */
const HEADING_EVENT = "stillunsung:list-heading";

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
 * change. When the pill row leaves the page, the header goes back to what the server drew.
 */
export function useListHeader(flags: readonly ShowFlags[], span: YearSpan | null, filter: BrowserFilter): void {
  const title = listTitle(filter.dates);
  useEffect(() => void (document.title = title), [title]);
  const text = useMemo(() => JSON.stringify(showListHeading(flags, span, filter)), [flags, span, filter]);
  useEffect(() => send(JSON.parse(text) as ListHeading), [text]);
  useEffect(() => () => send(null), []);
}

/**
 * The show list's tinted header (`PageHero`): the breadcrumb, the title and the key facts of
 * `heading`, which the server works out from the address. After the pill row sends a heading, the
 * header draws that one. On Next.js, `title`, `top` and `facts` are the parts that stream; the
 * plain server gives none.
 */
export function ListHero({ theme, heading, title, top, facts }: { theme: string; heading: ListHeading; title?: ReactNode; top?: ReactNode; facts?: ReactNode }) {
  const sent = useSentHeading();
  const shown = sent ?? heading;
  const crumbs = useMemo(() => (shown.steps.length > 0 ? <Breadcrumbs steps={shown.steps} current={shown.name} tinted /> : <EmptyCrumbs />), [shown]);
  return <PageHero theme={theme} name={shown.name} title={sent ? undefined : title} top={sent ? crumbs : (top ?? crumbs)} facts={sent || facts === undefined ? <FactTiles tiles={shown.tiles} /> : facts} />;
}
