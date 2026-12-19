"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { LINK } from "@/components/ui/styles";
import type { BandGroup } from "@/lib/band-group";
import { sheetButtonWords, shownOfWords, type ShowListChip } from "@/lib/shows/show-list";
import { bandCounts, kindCounts, NO_BROWSER_FILTER, pillWords, sameFilter, shownIds, yearBars, type BrowserFilter, type ShowFlags } from "@/lib/shows/show-filters";
import { yearsChosen, type YearSpan } from "@/lib/validation/show-list";
import { tidyKinds, type KindKey } from "@/lib/shows/show-kinds";
import { CheckList, PillPanel, YearsChooser } from "./pill-panels";
import { PeriodPill, PeriodYears, type PagePeriod } from "./period-pill";

/**
 * The shows a pill row filters: each show's facts, and the first and last year of them. On a year,
 * month or day page, `period` makes the Years pill the page's own (HSA-594).
 */
export interface PillScope {
  flags: readonly ShowFlags[];
  span: YearSpan | null;
  period?: PagePeriod;
}

type PanelKey = "years" | "bands" | "kinds";

const PILL = "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-pill border px-3 text-small font-medium";
const PILL_OFF = "border-line bg-paper text-ink hover:border-ink";
const PILL_ON = "border-ink bg-ink text-paper";
const PANEL = "absolute top-full z-30 mt-1 w-full rounded-card border border-line bg-paper p-3 shadow-soft sm:w-96";
const SHEET = "fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto overscroll-contain rounded-t-card border-t border-line bg-paper p-4 pt-2 shadow-soft";
const CHIP ="inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border border-line bg-band-bg px-3 text-small text-ink hover:border-ink";

/** One pill: a toggle (`pressed`) or the opener of a panel (`expanded`). Filled dark when in use. */
function Pill({ on, children, ...rest }: { on: boolean; children: ReactNode; onClick: () => void; "aria-pressed"?: boolean; "aria-expanded"?: boolean; "aria-controls"?: string; "data-pill"?: string; pillRef?: (node: HTMLButtonElement | null) => void }) {
  const { pillRef, ...props } = rest;
  return (
    <button type="button" ref={pillRef} {...props} className={`${PILL} ${on ? PILL_ON : PILL_OFF}`}>
      {children}
    </button>
  );
}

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

/** The open panel's body: Years (the shows page's, or a period page's), Band or Kind of show. */
function OpenPanel({ open, id, scope, filter, sheet, onFilter, onDone }: { open: PanelKey; id: string; scope: PillScope; filter: BrowserFilter; sheet: string | null; onFilter: (next: BrowserFilter) => void; onDone: () => void }) {
  const { span, period } = scope;
  if (open === "years" && span && period) return <PeriodYears id={id} period={period} span={span} filter={filter} sheet={sheet} onDone={onDone} />;
  if (open === "years" && span) {
    const from = filter.years?.from ?? span.first;
    const to = filter.years?.to ?? span.last;
    return (
      <PillPanel id={id} label="Years" sheet={sheet} onDone={onDone}>
        <YearsChooser bars={yearBars(scope.flags, filter, span)} span={span} from={from} to={to} onYears={(low, high) => onFilter({ ...filter, years: yearsChosen(low, high, span) })} />
      </PillPanel>
    );
  }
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

/**
 * The pill row (HSA-593): one slim row that finds shows, shared by every page that lists them.
 * Years, Band and Kind of show open a panel; Has a recording and Has a setlist turn on and off.
 * Then Clear (only when a filter is set), the chips of the filters a link set, and the count. A
 * page passes the shows it filters (`scope`) and the filter, and gets each change at once: no
 * apply button. One panel is open at a time; it closes on Done, on Escape, on a click outside, or
 * when its pill is clicked again. The row scrolls sideways on a narrow screen; the panel opens
 * under it, inside the screen. On a year, month or day page the Years pill is the page's own
 * (`scope.period`, HSA-594): it reads the period, between ‹ and ›. On a phone (HSA-598) the panel
 * is a bottom sheet over the dimmed page; a tap on the dimmed page closes it too.
 */
export function PillBar({ scope, filter, onFilter, chips = [], clearHref, onDone }: { scope: PillScope; filter: BrowserFilter; onFilter: (next: BrowserFilter) => void; chips?: readonly ShowListChip[]; clearHref: string; onDone?: () => void }) {
  const [open, setOpen] = useState<PanelKey | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pills = useRef<Partial<Record<PanelKey, HTMLButtonElement | null>>>({});
  const id = useId();
  const panelId = `${id}-panel`;
  const words = pillWords(filter);
  const shown = shownIds(scope.flags, filter).size;
  const filtered = chips.length > 0 || !sameFilter(filter, NO_BROWSER_FILTER);
  const phone = usePhone();

  function close(refocus: boolean) {
    const pill = open ? pills.current[open] : null;
    setOpen(null);
    if (refocus) pill?.focus();
  }

  function done() {
    close(true);
    onDone?.();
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
      <span aria-hidden="true" className="text-label">
        ▾
      </span>
    </Pill>
  );

  return (
    <div ref={rootRef} role="search" aria-label="Find shows" className="relative">
      <div className="flex items-center gap-2 overflow-x-auto py-1">
        {scope.period ? <PeriodPill period={scope.period}>{opener("years", true, scope.period.words)}</PeriodPill> : scope.span && opener("years", filter.years !== null, words.years)}
        {opener("bands", filter.bands.length > 0, words.bands)}
        {opener("kinds", tidyKinds(filter.kinds).length > 0, words.kinds)}
        <Pill on={filter.rec} aria-pressed={filter.rec} onClick={() => onFilter({ ...filter, rec: !filter.rec })}>
          Has a recording
        </Pill>
        <Pill on={filter.setlist} aria-pressed={filter.setlist} onClick={() => onFilter({ ...filter, setlist: !filter.setlist })}>
          Has a setlist
        </Pill>
        {filtered &&
          (chips.length > 0 ? (
            <Link href={clearHref} scroll={false} className={`${LINK} shrink-0 px-1 text-small`}>
              Clear
            </Link>
          ) : (
            <button type="button" onClick={() => onFilter(NO_BROWSER_FILTER)} className={`${LINK} shrink-0 cursor-pointer px-1 text-small`}>
              Clear
            </button>
          ))}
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
      {open && phone && <div aria-hidden="true" data-sheet-shade onClick={() => close(true)} className="fixed inset-0 z-40 bg-ink/30" />}
      {open && (
        <div ref={panelRef} className={phone ? SHEET : PANEL}>
          <OpenPanel open={open} id={panelId} scope={scope} filter={filter} sheet={phone ? sheetButtonWords(shown) : null} onFilter={onFilter} onDone={done} />
        </div>
      )}
    </div>
  );
}
