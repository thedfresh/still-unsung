"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { TabNav } from "@/components/admin/tab-nav";
import { LINK_CLASS, ROW_CLASS } from "@/components/admin/ui/styles";

/** The tabs of the Changes job, in order (HSA-438). Rules keeps its old address. */
export const CHANGES_TABS = [
  { id: "previews", label: "Previews", href: "/admin/changes/pending" },
  { id: "drafts", label: "Drafts", href: "/admin/changes/drafts" },
  { id: "rules", label: "Rules", href: "/admin/rules" },
  { id: "log", label: "Log", href: "/admin/changes" },
] as const;

export type ChangesTabId = (typeof CHANGES_TABS)[number]["id"];

/** The four tabs at the top of the list pane. The current tab has `aria-current`. */
export function ChangesTabs({ active }: { active: ChangesTabId }) {
  return <TabNav label="Changes" tabs={CHANGES_TABS} active={active} />;
}

/** `LINK_CLASS` with a row's height of 48 px. */
const ROW_LINK_CLASS = LINK_CLASS.replace("min-h-11", "min-h-12");

export interface ChangesListRow {
  id: string;
  /** Where the row opens its detail. A row with none shows its title as text. */
  href?: string;
  title: string;
  meta: string;
  /** Buttons of the row, beside its link (a server form). */
  actions?: ReactNode;
  /** The row holds the open detail, when the path alone does not say so. */
  current?: boolean;
}

/**
 * The list pane of a Changes tab (HSA-438): the tabs, a line that says what the list is, and one
 * row for each item. A row is at least 48 px tall. The open item is marked.
 */
export function ChangesList({ active, intro, empty, rows, footer }: { active: ChangesTabId; intro: string; empty: string; rows: ChangesListRow[]; footer?: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex flex-col gap-3 p-4">
      <ChangesTabs active={active} />
      <p className="text-small">{intro}</p>
      {rows.length === 0 ? (
        <p className="text-small">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => {
            const here = row.current ?? (row.href !== undefined && pathname === row.href);
            return (
              <li key={row.id} className={`${ROW_CLASS} flex flex-col gap-1 ${here ? "outline outline-2 outline-ink" : ""}`}>
                {row.href === undefined ? (
                  <p className="inline-flex min-h-12 items-center font-semibold">{row.title}</p>
                ) : (
                  <Link href={row.href} aria-current={here ? "page" : undefined} className={ROW_LINK_CLASS}>
                    {row.title}
                  </Link>
                )}
                <p className="text-small">{row.meta}</p>
                {row.actions}
              </li>
            );
          })}
        </ul>
      )}
      {footer}
    </div>
  );
}
