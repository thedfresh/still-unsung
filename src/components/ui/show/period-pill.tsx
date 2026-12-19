"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { yearBars, type BrowserFilter, type ShowFlags } from "@/lib/shows/show-filters";
import { yearsWords } from "@/lib/shows/show-list";
import { yearsChosen, type YearSpan } from "@/lib/validation/show-list";
import { PillPanel, YearsChooser } from "./pill-panels";

/** A ‹ or › step of the Years pill: the page before or after, with the pills' filters. */
export interface PeriodStep {
  href: string;
  words: string;
}

/**
 * The period of a year, month or day page, for its Years pill (HSA-594): the pill reads the
 * period, and ‹ › go to the page before and after. The panel's bars count every listed show
 * (`every`); a span or another year goes to the shows page (`onYears`).
 */
export interface PagePeriod {
  /** "1978", "May 1978". */
  words: string;
  /** The year the panel's slider starts at. */
  year: number;
  before: PeriodStep | null;
  after: PeriodStep | null;
  every: readonly ShowFlags[];
  onYears: (years: BrowserFilter["years"]) => void;
}

const STEP = "inline-flex min-h-9 min-w-8 shrink-0 items-center justify-center rounded-pill border border-line bg-paper px-2 text-small font-medium text-ink hover:border-ink";

/** One ‹ or › step, or nothing at the first or last page. */
function Step({ step, mark, rel, label }: { step: PeriodStep | null; mark: string; rel: "prev" | "next"; label: string }) {
  if (!step) return null;
  return (
    <Link href={step.href} rel={rel} scroll={false} aria-label={`${label}: ${step.words}`} className={STEP}>
      <span aria-hidden="true">{mark}</span>
    </Link>
  );
}

/** The Years pill of a period page: ‹, the pill that opens the panel (`children`), ›. */
export function PeriodPill({ period, children }: { period: PagePeriod; children: ReactNode }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <Step step={period.before} mark="‹" rel="prev" label="Before" />
      {children}
      <Step step={period.after} mark="›" rel="next" label="After" />
    </span>
  );
}

/**
 * The Years panel of a period page (HSA-594): the same bars and slider as the shows page, starting
 * at the page's year. The page lists only its period, so a span or another year is not a filter
 * here: the panel's button goes to the shows page with those years and the other pills' filters.
 * With the page's own year chosen, the button reads Done and only closes the panel. On a phone
 * (`sheet`), it then reads the sheet's words; with other years, it goes to the shows page there too.
 */
export function PeriodYears({ id, period, span, filter, sheet, onDone }: { id: string; period: PagePeriod; span: YearSpan; filter: BrowserFilter; sheet: string | null; onDone: () => void }) {
  const [years, setYears] = useState({ from: period.year, to: period.year });
  const moved = years.from !== period.year || years.to !== period.year;
  const go = () => period.onYears(yearsChosen(years.from, years.to, span));
  const goWords = `Show ${yearsWords(years)}`;
  return (
    <PillPanel id={id} label="Years" onDone={moved ? go : onDone} doneLabel={moved ? goWords : "Done"} sheet={sheet !== null && moved ? goWords : sheet}>
      <YearsChooser bars={yearBars(period.every, { ...filter, years: null }, span)} span={span} from={years.from} to={years.to} onYears={(from, to) => setYears({ from, to })} />
    </PillPanel>
  );
}
