"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AdminCrumb } from "@/components/admin/admin-crumb";
import { useFrameHeading } from "@/components/admin/admin-frame-context";

const HIT = "relative after:absolute after:-inset-y-1 after:inset-x-0";

/** The one-line header: the breadcrumb, the page's "Public page ↗" when it has one, and the account. */
export function AdminHeader({ account }: { account: ReactNode }) {
  const { publicHref } = useFrameHeading();
  return (
    <header className="flex min-h-[var(--spacing-header)] flex-wrap items-center justify-between gap-x-4 border-b border-line bg-paper px-4 split:h-[var(--spacing-header)] split:flex-nowrap">
      <AdminCrumb />
      <div className="flex min-w-0 items-center gap-3 text-small text-muted">
        {publicHref ? (
          // It opens in a new tab, so an open draft stays here.
          <Link href={publicHref} target="_blank" rel="noopener" className={`${HIT} inline-flex h-9 shrink-0 items-center font-semibold text-body underline-offset-4 hover:text-gold-darker hover:underline`}>
            Public page <span aria-hidden="true">↗</span>
            <span className="sr-only">(opens in a new tab)</span>
          </Link>
        ) : null}
        {account}
      </div>
    </header>
  );
}
