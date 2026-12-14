"use client";

import type { ReactNode } from "react";
import { AdminCrumb } from "@/components/admin/admin-crumb";

/**
 * The one-line header of the frame: the breadcrumb and the account. A record page's own controls
 * ("Back to <list>", the previous and next links, the ⋯ menu with the public page) are in its record
 * header, in the page (HSA-516).
 */
export function AdminHeader({ account }: { account: ReactNode }) {
  return (
    <header className="flex min-h-[var(--spacing-header)] flex-wrap items-center justify-between gap-x-4 border-b border-ground-line bg-ground px-4 split:h-[var(--spacing-header)] split:flex-nowrap">
      <div className="flex min-w-0 items-center gap-4 text-small">
        <AdminCrumb />
      </div>
      <div className="flex min-w-0 items-center gap-3 text-small text-ground-muted">{account}</div>
    </header>
  );
}
