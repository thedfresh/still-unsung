"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ADMIN_JOBS, adminJobOf, type AdminJobId } from "@/lib/admin-nav";

const ICON_PROPS = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

const ICONS: Record<AdminJobId, ReactNode> = {
  shows: (
    <svg {...ICON_PROPS}>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  ),
  works: (
    <svg {...ICON_PROPS}>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
    </svg>
  ),
  people: (
    <svg {...ICON_PROPS}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  ),
  bands: (
    <svg {...ICON_PROPS}>
      <circle cx="8" cy="8.5" r="3" />
      <circle cx="16.5" cy="8.5" r="3" />
      <path d="M2.5 19a5.5 5.5 0 0 1 11 0M11 19a5.5 5.5 0 0 1 11 0" />
    </svg>
  ),
  places: (
    <svg {...ICON_PROPS}>
      <path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  ),
  sources: (
    <svg {...ICON_PROPS}>
      <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Z" />
      <path d="M5 17a3 3 0 0 1 3-3h11" />
    </svg>
  ),
  changes: (
    <svg {...ICON_PROPS}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  ),
  settings: (
    <svg {...ICON_PROPS}>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </svg>
  ),
};

/**
 * The admin rail: a dark column that is always in view. Each item is a job; the current job has a
 * gold bar. Changes carries a count badge of the open previews and the kept drafts (HSA-438); it
 * is hidden at 0.
 */
export function AdminRail({ changesCount = 0 }: { changesCount?: number }) {
  const current = adminJobOf(usePathname());
  const item = (job: (typeof ADMIN_JOBS)[number]) => {
    const here = job.id === current;
    return (
      <li key={job.id} className={job.foot ? "mt-auto" : undefined}>
        <Link
          href={job.href}
          aria-current={here ? "page" : undefined}
          className={`relative flex h-[60px] w-full flex-col items-center justify-center gap-0.5 text-[0.75rem] font-semibold leading-none no-underline hover:bg-white/10 hover:text-white focus-visible:outline-offset-[-3px] focus-visible:outline-gold ${here ? "bg-white/10 text-white" : "text-rail-ink"}`}
        >
          {here ? <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gold" /> : null}
          {ICONS[job.id]}
          {job.label}
          {job.id === "changes" && changesCount > 0 ? (
            <span data-testid="changes-badge" className="absolute left-1/2 top-1.5 ml-1.5 min-w-4 rounded-pill bg-gold px-1 text-center text-[0.6875rem] font-bold leading-4 text-ink">
              <span aria-hidden>{changesCount}</span>
              <span className="sr-only">{changesCount} open previews and kept drafts</span>
            </span>
          ) : null}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Admin" className="w-[var(--spacing-rail)] sticky top-0 h-dvh shrink-0 bg-rail">
      <ul className="flex h-full flex-col">{ADMIN_JOBS.map(item)}</ul>
    </nav>
  );
}
