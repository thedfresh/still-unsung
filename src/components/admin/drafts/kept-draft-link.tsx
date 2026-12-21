"use client";

import { AdminLink } from "@/components/admin/ui/admin-link";
import type { MouseEvent, ReactNode } from "react";

/**
 * A link to another page that edits the same draft (HSA-373: a show row and its work's lyric
 * page). It keeps the draft on the server first, then loads the page afresh, so the page reads the
 * draft as kept and never a copy the browser held from an earlier visit. It opens the page in the
 * same tab only: a modifier or middle click does the same, so two pages never write one draft.
 */
export function KeptDraftLink({ href, keep, disabled = false, className, children }: { href: string; keep: () => Promise<boolean>; disabled?: boolean; className?: string; children: ReactNode }) {
  const follow = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (disabled) return;
    void keep().then((kept) => {
      // A draft the server did not keep stays on this page; the editor shows DRAFT_NOT_KEPT.
      if (kept) window.location.assign(href);
    });
  };
  // A middle click does not send a click event: instead of a new tab, follow the link here too.
  const stopAux = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (e.button === 1) follow(e);
  };
  return (
    <AdminLink href={href} aria-disabled={disabled || undefined} className={className} onClick={follow} onAuxClick={stopAux}>
      {children}
    </AdminLink>
  );
}
