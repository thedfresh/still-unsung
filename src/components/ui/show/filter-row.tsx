"use client";

import { barHref, linkPills, SHOWS_BAR, songMarkStyle, unknownLines, type FilterBar, type LinkFilters } from "@/lib/shows/link-filters";
import { shownIds, type BrowserFilter, type CardSection } from "@/lib/shows/show-filters";
import { CardsStyle, PageStyle } from "./cards-style";
import { PillBar, type PillScope } from "./pill-bar";

/**
 * A filter row with pickers and what it does to the server's rows under it, for the show list
 * (`FilteredCards`) and the record pages (`FilteredLines`): the pill row, a line when a name is
 * unknown or no show matches, the mark on a picked song, and the style that hides the shows the
 * browser's filter leaves out. `bar` says where the row is and its controls.
 */
export function FilterRow({ scope, groups, links, bar = SHOWS_BAR, filter, onFilter }: { scope: PillScope; groups: CardSection[]; links: LinkFilters; bar?: FilterBar; filter: BrowserFilter; onFilter: (next: BrowserFilter) => void }) {
  // On a phone the row's count can be out of view, so an empty list says it in the page too.
  const unknown = unknownLines(links);
  const none = bar.record ? "No show matches these filters." : "No show in the archive matches these filters.";
  const lines = unknown.length > 0 || shownIds(scope.flags, filter).size > 0 ? unknown : [none];
  const mark = songMarkStyle(links);
  return (
    <>
      <PillBar scope={scope} filter={filter} onFilter={onFilter} links={linkPills(links, filter, bar)} clearHref={barHref(bar)} server={{ bar, links }} />
      {lines.map((line) => (
        <p key={line} className="text-ink">
          {line}
        </p>
      ))}
      {mark && <PageStyle css={mark} />}
      <CardsStyle flags={scope.flags} filter={filter} sections={groups} />
    </>
  );
}
