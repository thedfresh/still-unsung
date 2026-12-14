"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { HIT } from "@/components/admin/ui/styles";
import { backToIndex } from "@/lib/admin-index";

/**
 * "Back to <list>" in the header of a record page (HSA-502): the index of the record's type with the
 * filters, sort and page it had, scrolled to the record's row. Nothing on a page that is not a record.
 */
export function BackToIndex() {
  const back = backToIndex(usePathname(), useSearchParams());
  if (!back) return null;
  return (
    <Link
      href={back.href}
      className={`${HIT} inline-flex h-9 shrink-0 items-center gap-1 font-semibold text-body underline underline-offset-4 hover:text-gold-darker`}
    >
      <span aria-hidden="true">←</span>
      {back.label}
    </Link>
  );
}
