"use client";

import { AdminLink } from "@/components/admin/ui/admin-link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AdminMenu } from "@/components/admin/admin-menu";
import { AdminSearch } from "@/components/admin/admin-search";
import { ADMIN_JOBS, adminJobOf } from "@/lib/admin-nav";

const TABS = ADMIN_JOBS.filter((job) => !job.inMenu);
const MENU = ADMIN_JOBS.filter((job) => job.inMenu);

/**
 * The admin top bar (HSA-526), 56 px on the sand ground: "Still Unsung admin", a tab for each
 * record type (the current job is a white raised tab, with `aria-current`), the search box, and
 * the menu with Settings and Changes. The Changes count of what waits shows on the menu button.
 * `account` ("Signed in as …") is in the menu. Narrower than 900 px the bar wraps.
 * The bar sits above the page (`relative z-40`): the search matches and the menu hang over the
 * sticky record headers (z-20 and z-30) and the save bar (z-30).
 */
export function AdminTopBar({ changesCount = 0, account }: { changesCount?: number; account?: ReactNode }) {
  const current = adminJobOf(usePathname());
  return (
    <header className="relative z-40 flex min-h-14 shrink-0 flex-wrap items-center gap-x-1.5 gap-y-2 border-b border-ground-line bg-ground px-4 py-2 split:h-14 split:flex-nowrap split:px-5 split:py-0">
      <p className="mr-3 shrink-0 text-base font-bold text-ink">
        Still Unsung <span className="font-medium text-ground-muted">admin</span>
      </p>
      <nav aria-label="Admin" className="order-last w-full min-w-0 overflow-x-auto split:order-none split:w-auto">
        <ul className="flex items-center gap-1">
          {TABS.map((job) => {
            const here = job.id === current;
            return (
              <li key={job.id} className="shrink-0">
                <AdminLink
                  href={job.href}
                  aria-current={here ? "page" : undefined}
                  className={`flex h-9 items-center rounded-button px-3 text-small no-underline hover:text-ink ${here ? "bg-paper font-semibold text-ink shadow-lift" : "text-ground-muted hover:bg-paper/60"}`}
                >
                  {job.label}
                </AdminLink>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2 split:flex-none">
        <AdminSearch />
        <AdminMenu jobs={MENU} current={current} changesCount={changesCount} account={account} />
      </div>
    </header>
  );
}
