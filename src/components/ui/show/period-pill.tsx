"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { BrowserFilter, ShowFlags } from "@/lib/shows/show-filters";

/** A ‹ or › step of the Years pill: the page before or after, with the pills' filters. */
export interface PeriodStep {
  href: string;
  words: string;
}

/**
 * The period of a year, month or day page, for its Years pill (HSA-594): the pill reads the
 * period, and ‹ › go to the page before and after. The pickers and the year chart count every
 * listed show (`every`); a new span goes to the shows page (`onYears`, HSA-618).
 */
export interface PagePeriod {
  /** "1978", "May 1978". */
  words: string;
  /** The year both pickers start at. */
  year: number;
  before: PeriodStep | null;
  after: PeriodStep | null;
  every: readonly ShowFlags[];
  onYears: (years: BrowserFilter["years"]) => void;
}

const STEP = "inline-flex min-h-9 min-w-8 shrink-0 items-center justify-center rounded-pill border border-tan bg-cream px-2 text-small font-medium text-ink hover:border-gold-darker";

/** One ‹ or › step, or nothing at the first or last page. */
function Step({ step, mark, rel, label }: { step: PeriodStep | null; mark: string; rel: "prev" | "next"; label: string }) {
  if (!step) return null;
  return (
    <Link href={step.href} rel={rel} scroll={false} aria-label={`${label}: ${step.words}`} className={STEP}>
      <span aria-hidden="true">{mark}</span>
    </Link>
  );
}

/** The Years pill of a period page: ‹, the pill (`children`), ›. */
export function PeriodPill({ period, children }: { period: PagePeriod; children: ReactNode }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <Step step={period.before} mark="‹" rel="prev" label="Before" />
      {children}
      <Step step={period.after} mark="›" rel="next" label="After" />
    </span>
  );
}
