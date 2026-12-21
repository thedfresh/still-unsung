"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { LINK } from "@/components/ui/styles";
import type { BandGroup } from "@/lib/band-group";
import { sheetButtonWords, shownOfWords, type ShowListChip } from "@/lib/shows/show-list";
import { isSingle, isWholeYears, periodSteps, periodWords, yearsPeriod, type Period } from "@/lib/shows/period";
import { bandCounts, kindCounts, NO_BROWSER_FILTER, pillWords, sameFilter, shownIds, yearBars, yearChoices, yearsWithShows, type BrowserFilter, type ShowFlags } from "@/lib/shows/show-filters";
import { yearsChosen, type YearSpan } from "@/lib/validation/show-list";
import { tidyKinds, type KindKey } from "@/lib/shows/show-kinds";
import { CheckList, PillPanel } from "./pill-panels";
import { PeriodPill, type PeriodStep, type PeriodSteps } from "./period-pill";
import { Chevron, Pill } from "./pill";
import { YearChart, YearsPill } from "./years-pill";

/** The shows a pill row filters: each show's facts, and the first and last year of them. */
export interface PillScope {
  flags: readonly ShowFlags[];
  span: YearSpan | null;
}

type PanelKey = "bands" | "kinds";

const PANEL = "absolute top-full z-30 mt-1 w-full rounded-card border border-tan bg-cream p-3 shadow-soft sm:w-96";
const SHEET = "fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto overscroll-contain rounded-t-card border-t border-tan bg-cream p-4 pt-2 shadow-soft";
const CHIP = "inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border border-tan bg-cream px-3 text-small text-ink hover:border-gold-darker";

/** Below Tailwind's `sm` breakpoint a pill's panel is a bottom sheet (HSA-598). */
const PHONE = "(width < 40rem)";
const phoneQuery = () => (typeof window.matchMedia === "function" ? window.matchMedia(PHONE) : null);
function onPhoneChange(onChange: () => void) {
  const query = phoneQuery();
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

/** True on a screen narrower than `sm`. The server renders no panel, so it says false. */
function usePhone(): boolean {
  return useSyncExternalStore(onPhoneChange, () => phoneQuery()?.matches ?? false, () => false);
}

/** Toggle one value in a list. */
function toggled<V>(values: readonly V[], value: V): V[] {
  return values.includes(value) ? values.filter((one) => one !== value) : [...values, value];
}

/** The open panel's body: Band or Kind of show. */
function OpenPanel({ open, id, scope, filter, sheet, onFilter, onDone }: { open: PanelKey; id: string; scope: PillScope; filter: BrowserFilter; sheet: string | null; onFilter: (next: BrowserFilter) => void; onDone: () => void }) {
  if (open === "bands") {
    return (
      <PillPanel id={id} label="Band" sheet={sheet} onDone={onDone}>
        <CheckList<BandGroup> legend="Bands" dots choices={bandCounts(scope.flags, filter).map((one) => ({ ...one, value: one.value as BandGroup }))} onToggle={(group) => onFilter({ ...filter, bands: toggled(filter.bands, group) })} />
      </PillPanel>
    );
  }
  if (open === "kinds") {
    return (
      <PillPanel id={id} label="Kind of show" sheet={sheet} onDone={onDone}>
        <CheckList<KindKey> legend="Kinds of show" choices={kindCounts(scope.flags, filter)} onToggle={(kind) => onFilter({ ...filter, kinds: toggled(filter.kinds, kind) })} />
      </PillPanel>
    );
  }
  return null;
}

/** The years the Years pill and the year chart read: the ends of the date span, or of every year with no span. */
function yearsView(span: YearSpan, filter: BrowserFilter): { from: number; to: number } {
  return { from: filter.dates?.from.year ?? span.first, to: filter.dates?.to.year ?? span.last };
}

/**
 * Choose a span of whole years, from the pickers or a bar of the chart (one behaviour for both,
 * HSA-631): a filter in place. A span over every year is no date filter.
 */
function chooseYears(span: YearSpan, filter: BrowserFilter, onFilter: (next: BrowserFilter) => void) {
  return (low: number, high: number) => {
    const years = yearsChosen(low, high, span);
    onFilter({ ...filter, dates: years && yearsPeriod(years.from, years.to) });
  };
}

/**
 * The ‹ › steps of a single year, month or day (HSA-594, HSA-631): each filters in place to the
 * period before or after (`periodSteps`: a year steps to the nearest year with shows). A page that
 * keeps the filter in its address (`hrefOf`) gives each step its link; without it, no steps.
 */
function stepsOf(dates: Period | null, shows: readonly ShowFlags[], filter: BrowserFilter, onFilter: (next: BrowserFilter) => void, hrefOf?: (filter: BrowserFilter) => string): PeriodSteps | null {
  if (!dates || !isSingle(dates) || !hrefOf) return null;
  const { before, after } = periodSteps(dates, yearsWithShows(shows));
  const step = (period: Period | null): PeriodStep | null => {
    if (!period) return null;
    const next = { ...filter, dates: period };
    return { href: hrefOf(next), words: periodWords(period), onStep: () => onFilter(next) };
  };
  return { before: step(before), after: step(after) };
}

/**
 * The Years pill of the row (HSA-618): the date span's years in the pickers. A month, a day or a
 * range of months names its period first (`label`). A single year, month or day sits between its
 * ‹ and › (`stepsOf`).
 */
function RowYears({ scope, span, filter, chart, chartId, onChart, onFilter, hrefOf }: { scope: PillScope; span: YearSpan; filter: BrowserFilter; chart: boolean; chartId: string; onChart: () => void; onFilter: (next: BrowserFilter) => void; hrefOf?: (filter: BrowserFilter) => string }) {
  const { dates } = filter;
  const { from, to } = yearsView(span, filter);
  const pill = (
    <YearsPill
      choices={yearChoices(scope.flags, filter, [from, to])}
      from={from}
      to={to}
      set={dates !== null}
      label={dates && !isWholeYears(dates) ? periodWords(dates) : undefined}
      chart={chart}
      chartId={chartId}
      onChart={onChart}
      onYears={chooseYears(span, filter, onFilter)}
    />
  );
  const steps = stepsOf(dates, scope.flags, filter, onFilter, hrefOf);
  return steps ? <PeriodPill steps={steps}>{pill}</PeriodPill> : pill;
}

/**
 * The pill row (HSA-593): one slim row that finds shows, shared by every page that lists them.
 * The Years pill comes first (`RowYears`, HSA-618): two pickers that apply at once, and a button
 * that opens the year chart under the whole row (off when the page opens). Band and Kind of show
 * open a panel; Has a recording and Has a setlist turn on and off. Then "Clear filters" (only
 * when a filter is set), the chips of the filters a link set, and the count. A page passes the
 * shows it filters (`scope`) and the filter, and gets each change at once: no apply button. A page
 * that keeps the filter in its address passes that address (`hrefOf`), for the ‹ › links. One
 * panel is open at a time; it closes on Done, on Escape, on a click outside, or when its pill is
 * clicked again. The row scrolls sideways on a narrow screen; the panel opens under it, inside the
 * screen. On a phone (HSA-598) the panel is a bottom sheet over the dimmed page; a tap on the
 * dimmed page closes it too.
 */
export function PillBar({ scope, filter, onFilter, chips = [], clearHref, hrefOf }: { scope: PillScope; filter: BrowserFilter; onFilter: (next: BrowserFilter) => void; chips?: readonly ShowListChip[]; clearHref: string; hrefOf?: (filter: BrowserFilter) => string }) {
  const [open, setOpen] = useState<PanelKey | null>(null);
  const [chart, setChart] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pills = useRef<Partial<Record<PanelKey, HTMLButtonElement | null>>>({});
  const id = useId();
  const panelId = `${id}-panel`;
  const chartId = `${id}-chart`;
  const words = pillWords(filter);
  const shown = shownIds(scope.flags, filter).size;
  const filtered = chips.length > 0 || !sameFilter(filter, NO_BROWSER_FILTER);
  const phone = usePhone();
  const chartView = scope.span && { ...yearsView(scope.span, filter), span: scope.span };

  function close(refocus: boolean) {
    const pill = open ? pills.current[open] : null;
    setOpen(null);
    if (refocus) pill?.focus();
  }


  // The open panel: under its pill where it fits, else moved left to stay inside the row; its first control takes the focus.
  // A phone's sheet spans the screen.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const panel = panelRef.current;
    const pill = open ? pills.current[open] : null;
    if (!root || !panel || !pill) return;
    const left = pill.getBoundingClientRect().left - root.getBoundingClientRect().left;
    panel.style.left = phone ? "" : `${Math.max(0, Math.min(left, root.clientWidth - panel.offsetWidth))}px`;
    panel.querySelector<HTMLElement>("input, button")?.focus();
  }, [open, phone]);

  // The page behind an open sheet does not scroll.
  useEffect(() => {
    if (!open || !phone) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = before);
  }, [open, phone]);

  // Escape and a click outside the row close the panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(null);
      pills.current[open]?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const opener = (key: PanelKey, on: boolean, label: string) => (
    <Pill on={on} onClick={() => setOpen(open === key ? null : key)} data-pill={key} aria-expanded={open === key} aria-controls={open === key ? panelId : undefined} pillRef={(node) => void (pills.current[key] = node)}>
      {label}
      <Chevron className={on ? "" : "text-gold-darker"} />
    </Pill>
  );

  return (
    <div ref={rootRef} role="search" aria-label="Find shows" className="relative">
      <div className="flex items-center gap-2 overflow-x-auto py-1">
        {scope.span && <RowYears scope={scope} span={scope.span} filter={filter} chart={chart} chartId={chartId} onChart={() => setChart(!chart)} onFilter={onFilter} hrefOf={hrefOf} />}
        {opener("bands", filter.bands.length > 0, words.bands)}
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
      {chart && chartView && <YearChart id={chartId} bars={yearBars(scope.flags, filter, chartView.span)} from={chartView.from} to={chartView.to} onYear={(year) => chooseYears(chartView.span, filter, onFilter)(year, year)} />}
      {open && phone &&<div aria-hidden="true" data-sheet-shade onClick={() => close(true)} className="fixed inset-0 z-40 bg-ink/30" />}
      {open && (
        <div ref={panelRef} className={phone ? SHEET : PANEL}>
          <OpenPanel open={open} id={panelId} scope={scope} filter={filter} sheet={phone ? sheetButtonWords(shown) : null} onFilter={onFilter} onDone={() => close(true)} />
        </div>
      )}
    </div>
  );
}
