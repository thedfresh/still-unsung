"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SAVE_BAR_ROOM } from "@/components/admin/save-bar";
import { TextLink } from "@/components/admin/ui/components";
import { ROW_CLASS } from "@/components/admin/ui/styles";

export interface ListsPaneItem {
  slug: string;
  plural: string;
  count: number;
}

/**
 * The list pane of Lists (HSA-435), a page of Settings since HSA-502: a way back to Settings and
 * one row for each short list. The open list is marked.
 */
export function ListsPane({ lists }: { lists: ListsPaneItem[] }) {
  const pathname = usePathname();
  // A list's page has the evidence bar at the foot of the window, over this pane too: leave room under the last row.
  const barShows = pathname.startsWith("/admin/lists/");
  return (
    <div className={`flex flex-col gap-3 p-4 ${barShows ? SAVE_BAR_ROOM : ""}`}>
      <TextLink href="/admin/settings">Back to Settings</TextLink>
      <p className="text-small">Short lists that other records pick from.</p>
      <ul className="flex flex-col gap-2">
        {lists.map((list) => {
          const here = pathname === `/admin/lists/${list.slug}`;
          return (
            <li key={list.slug} className={`${ROW_CLASS} ${here ? "outline outline-2 outline-ink" : ""}`}>
              <Link
                href={`/admin/lists/${list.slug}`}
                aria-current={here ? "page" : undefined}
                className="inline-flex min-h-11 items-center font-semibold text-gold-darker underline underline-offset-2 hover:text-ink"
              >
                {list.plural}
              </Link>
              <p className="text-small">
                {list.count} {list.count === 1 ? "value" : "values"}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
