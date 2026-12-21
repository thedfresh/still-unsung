"use client";

import { AdminLink } from "@/components/admin/ui/admin-link";
import { usePathname, useSearchParams } from "next/navigation";
import { useId } from "react";
import { HIT } from "@/components/admin/ui/styles";
import { backToIndex } from "@/lib/admin-index";

const LINK = `${HIT} inline-flex h-9 shrink-0 items-center gap-1 font-semibold`;

/**
 * "Back to <list>" in the header of a record page (HSA-502): the index of the record's type with the
 * filters, sort and page it had, scrolled to the record's row. Nothing on a page that is not a record.
 * While the draft has unsaved changes it waits, as the previous and next links do (HSA-517): a
 * disabled link that names the reason. `onLeave` runs before it opens (the show keeps its draft).
 */
export function BackToIndex({ waits = null, onLeave }: { waits?: string | null; onLeave?: () => void }) {
  const back = backToIndex(usePathname(), useSearchParams());
  const reasonId = useId();
  if (!back) return null;
  if (waits) {
    return (
      <span role="link" aria-disabled="true" aria-label={back.label} aria-describedby={reasonId} title={waits} className={`${LINK} text-muted`}>
        <span aria-hidden="true">←</span>
        {back.label}
        <span id={reasonId} className="sr-only">
          {waits}
        </span>
      </span>
    );
  }
  return (
    <AdminLink href={back.href} onClick={onLeave} className={`${LINK} text-body underline underline-offset-4 hover:text-gold-darker`}>
      <span aria-hidden="true">←</span>
      {back.label}
    </AdminLink>
  );
}
