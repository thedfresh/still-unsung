"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** A ‹ or › step of the Years pill: the period before or after, its address, and what a click does. */
export interface PeriodStep {
  /** The list's address at that period, with the other filters: the link with no script. */
  href: string;
  words: string;
  /** Filter in place to that period (HSA-631). */
  onStep: () => void;
}

/** The steps either side of a single year, month or day (HSA-594): each null at the first or last. */
export interface PeriodSteps {
  before: PeriodStep | null;
  after: PeriodStep | null;
}

const STEP = "inline-flex min-h-9 min-w-8 shrink-0 items-center justify-center rounded-pill border border-tan bg-cream px-2 text-small font-medium text-ink hover:border-gold-darker";

/** One ‹ or › step, or nothing at the first or last period. A click filters in place; the link is for no script and a new tab. */
function Step({ step, mark, rel, label }: { step: PeriodStep | null; mark: string; rel: "prev" | "next"; label: string }) {
  if (!step) return null;
  return (
    <Link
      href={step.href}
      rel={rel}
      scroll={false}
      aria-label={`${label}: ${step.words}`}
      className={STEP}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        step.onStep();
      }}
    >
      <span aria-hidden="true">{mark}</span>
    </Link>
  );
}

/** The Years pill of a single year, month or day: ‹, the pill (`children`), ›. */
export function PeriodPill({ steps, children }: { steps: PeriodSteps; children: ReactNode }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <Step step={steps.before} mark="‹" rel="prev" label="Before" />
      {children}
      <Step step={steps.after} mark="›" rel="next" label="After" />
    </span>
  );
}
