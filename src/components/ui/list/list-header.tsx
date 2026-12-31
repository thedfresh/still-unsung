import type { ReactNode } from "react";
import type { FactTile } from "@/components/ui/record/fact-tiles";
import { PAGE_COLUMN } from "@/components/ui/styles";

/** A title longer than this many characters gets the smaller size, so a filtered Shows title stays on one line more often. */
const LONG_TITLE = 24;

/** The size classes of a list page's title: the smaller size for a long one. */
export function listTitleSize(name: string): string {
  return name.length > LONG_TITLE ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl";
}

/**
 * The key facts of a list page in one row (HSA-681, drawing A1): each figure over its small label,
 * with a thin line in the band colour between them. The row does not wrap: on a phone it is one row
 * under the title. It stays a `<dl>`: the label is the `<dt>` and comes first for a screen reader;
 * `flex-col-reverse` draws it under the figure. The values come from the counting rules; the row
 * only shows them.
 */
export function ListFacts({ tiles }: { tiles: readonly FactTile[] }) {
  if (tiles.length === 0) return null;
  return (
    <dl className="flex shrink-0 divide-x divide-band-bar" data-key-facts>
      {tiles.map((tile) => (
        <div key={tile.label} className="flex min-w-0 flex-col-reverse justify-end px-3 first:pl-0 last:pr-0 sm:px-4">
          <dt className="text-xs leading-4 text-body">{tile.label}</dt>
          <dd className="font-display text-lg leading-6 font-semibold whitespace-nowrap text-ink sm:text-xl">{tile.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The one-row header of the list pages Shows, Songs, Places and Bands (HSA-681, drawing A1): the
 * band's tint under its top bar, the title at the left in the band's ink, and the key facts at the
 * right (`ListFacts`). On a phone the facts are one row under the title. A fine double line in the
 * band colour closes the header. `before` and `after` sit in the title's row: a filtered Shows page
 * puts its breadcrumb before the title and its ‹ › steps after it, so a filter adds no row. Record
 * pages and search keep their own header (`PageHero`).
 */
export function ListHeader({
  theme,
  name,
  title,
  before,
  after,
  facts,
}: {
  /** The band theme class of the header. */
  theme: string;
  /** The page's name: the `<h1>`, and the rule for its size. */
  name: string;
  /** The `<h1>`'s content when it is not `name` alone: on Next.js, a title that streams, with `name` as its fallback. */
  title?: ReactNode;
  /** In the title's row, before the title: the breadcrumb. */
  before?: ReactNode;
  /** In the title's row, after the title: the ‹ › steps. */
  after?: ReactNode;
  /** The key facts at the right (`ListFacts`). */
  facts?: ReactNode;
}) {
  return (
    <header data-band-hero="" data-list-header="" className={`${theme} border-t-6 border-band-bar bg-band-bg shadow-[inset_0_2px_0_var(--band-bar2)]`}>
      <div className={`${PAGE_COLUMN} flex flex-col gap-2 py-3 sm:min-h-21 sm:flex-row sm:items-center sm:justify-between sm:gap-8`}>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {before}
          <h1 className={`min-w-0 break-words font-display leading-tight font-semibold tracking-tight text-band-ink ${listTitleSize(name)}`}>{title ?? name}</h1>
          {after}
        </div>
        {facts}
      </div>
      <div aria-hidden="true" className="h-1.5 border-y border-band-bar bg-transparent" />
    </header>
  );
}
