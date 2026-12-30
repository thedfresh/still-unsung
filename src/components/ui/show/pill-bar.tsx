"use client";

import Link from "next/link";
import { useRef } from "react";
import { PanelBox, usePanels } from "@/components/ui/filter-panels";
import { LINK } from "@/components/ui/styles";
import type { BandGroup } from "@/lib/band-group";
import { sheetButtonWords, shownOfWords, type ShowListChip } from "@/lib/shows/show-list";
import { bandCounts, kindCounts, NO_BROWSER_FILTER, pillWords, sameFilter, shownIds, type BrowserFilter, type ShowFlags } from "@/lib/shows/show-filters";
import type { YearSpan } from "@/lib/validation/show-list";
import { tidyKinds, type KindKey } from "@/lib/shows/show-kinds";
import { DatesPanel, DatesPill } from "./dates-pill";
import { CheckList, PillPanel } from "./pill-panels";
import { Chevron, Pill } from "./pill";

/** The shows a pill row filters: each show's facts, and the first and last year of them. */
export interface PillScope {
  flags: readonly ShowFlags[];
  span: YearSpan | null;
}

type PanelKey = "dates" | "bands" | "kinds";

const CHIP = "inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border border-tan bg-cream px-3 text-small text-ink hover:border-gold-darker";

/** Toggle one value in a list. */
function toggled<V>(values: readonly V[], value: V): V[] {
  return values.includes(value) ? values.filter((one) => one !== value) : [...values, value];
}

/** The open panel's body: Dates, Band or Kind of show. */
function OpenPanel({ open, id, scope, filter, sheet, onFilter, onDone }: { open: PanelKey; id: string; scope: PillScope; filter: BrowserFilter; sheet: string | null; onFilter: (next: BrowserFilter) => void; onDone: () => void }) {
  if (open === "dates") return <DatesPanel id={id} flags={scope.flags} filter={filter} sheet={sheet} onFilter={onFilter} onDone={onDone} />;
  if (open === "bands") {
    return (
      <PillPanel id={id} label="Band" sheet={sheet} onDone={onDone}>
        <CheckList<BandGroup> legend="Bands" dots choices={bandCounts(scope.flags, filter).map((one) => ({ ...one, value: one.value as BandGroup }))} onToggle={(group) => onFilter({ ...filter, bands: toggled(filter.bands, group) })} />
      </PillPanel>
    );
  }
  return (
    <PillPanel id={id} label="Kind of show" sheet={sheet} onDone={onDone}>
      <CheckList<KindKey> legend="Kinds of show" choices={kindCounts(scope.flags, filter)} onToggle={(kind) => onFilter({ ...filter, kinds: toggled(filter.kinds, kind) })} />
    </PillPanel>
  );
}

/**
 * The pill row (HSA-593): one slim row that finds shows, shared by every page that lists them.
 * The Dates pill comes first (HSA-672): it opens the picker of years by decade, with a box for a
 * typed date. Band and Kind of show open a panel; Has a recording and Has a setlist turn on and
 * off. Then "Clear filters" (only when a filter is set), the chips of the filters a link set, and
 * the count. A page passes the shows it filters (`scope`) and the filter, and gets each change at
 * once: no apply button. A page with no dated show has no Dates pill. A page of one band leaves out
 * the Band pill (`bands` false). One panel is open at a time (`usePanels`); Done closes it too. The
 * row scrolls sideways on a narrow screen; the panel opens under it, inside the screen, and on a
 * phone as a bottom sheet. The steps to the year before and after are in the page's header
 * (`ListHero`), not here.
 */
export function PillBar({ scope, filter, onFilter, chips = [], clearHref, bands = true }: { scope: PillScope; filter: BrowserFilter; onFilter: (next: BrowserFilter) => void; chips?: readonly ShowListChip[]; clearHref: string; bands?: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panels = usePanels<PanelKey>(rootRef);
  const { open } = panels;
  const words = pillWords(filter);
  const shown = shownIds(scope.flags, filter).size;
  const filtered = chips.length > 0 || !sameFilter(filter, NO_BROWSER_FILTER);

  const opener = (key: PanelKey, on: boolean, label: string) => (
    <Pill on={on} {...panels.opener(key)}>
      {label}
      <Chevron className={on ? "" : "text-gold-darker"} />
    </Pill>
  );

  return (
    <div ref={rootRef} role="search" aria-label="Find shows" className="relative">
      <div className="flex items-center gap-2 overflow-x-auto py-1">
        {scope.span && <DatesPill words={words.dates} set={filter.dates !== null || filter.on !== null} opener={panels.opener("dates")} onClear={() => onFilter({ ...filter, dates: null, on: null })} />}
        {bands && opener("bands", filter.bands.length > 0, words.bands)}
        {opener("kinds", tidyKinds(filter.kinds).length > 0, words.kinds)}
        <Pill on={filter.rec} aria-pressed={filter.rec} onClick={() => onFilter({ ...filter, rec: !filter.rec })}>
          Has a recording
        </Pill>
        <Pill on={filter.setlist} aria-pressed={filter.setlist} onClick={() => onFilter({ ...filter, setlist: !filter.setlist })}>
          Has a setlist
        </Pill>
        {filtered && (
          // One link clears every filter. With no link's filter, the pills clear in place, with no page load.
          <Link
            href={clearHref}
            scroll={false}
            onClick={(event) => {
              if (chips.length > 0) return;
              event.preventDefault();
              onFilter(NO_BROWSER_FILTER);
            }}
            className={`${LINK} shrink-0 px-1 text-small`}
          >
            Clear filters
          </Link>
        )}
        {chips.length > 0 && (
          <ul aria-label="Filters from the link" className="flex shrink-0 items-center gap-2">
            {chips.map((chip) => (
              <li key={chip.key}>
                <Link href={chip.href} scroll={false} aria-label={`Remove ${chip.label}`} className={CHIP}>
                  {chip.label} <span aria-hidden="true">×</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p role="status" className="ml-auto shrink-0 whitespace-nowrap pl-2 text-small text-body">
          {shown === 0 ? "No show matches." : shownOfWords(shown, scope.flags.length)}
        </p>
      </div>
      {open && (
        <PanelBox phone={panels.phone} onShade={() => panels.close(true)}>
          <OpenPanel open={open} id={panels.panelId} scope={scope} filter={filter} sheet={panels.phone ? sheetButtonWords(shown) : null} onFilter={onFilter} onDone={() => panels.close(true)} />
        </PanelBox>
      )}
    </div>
  );
}
