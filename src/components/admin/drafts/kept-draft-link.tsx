"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

/**
 * A link to another page that edits the same draft (HSA-373: a show row and its work's lyric
 * page). It keeps the draft on the server first, then loads the page afresh, so the page reads the
 * draft as kept and never a copy the browser held from an earlier visit. A click that opens a new
 * tab keeps the draft and leaves the page as it is.
 */
export function KeptDraftLink({ href, keep, disabled = false, className, children }: { href: string; keep: () => Promise<void>; disabled?: boolean; className?: string; children: ReactNode }) {
  const follow = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      void keep();
      return;
    }
    e.preventDefault();
    if (disabled) return;
    void keep().finally(() => window.location.assign(href));
  };
  return (
    <Link href={href} prefetch={false} aria-disabled={disabled || undefined} className={className} onClick={follow}>
      {children}
    </Link>
  );
}
