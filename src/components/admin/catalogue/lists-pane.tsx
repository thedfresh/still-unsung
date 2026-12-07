"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CatalogueTabs } from "@/components/admin/catalogue/catalogue-tabs";
import { ROW_CLASS } from "@/components/admin/ui/styles";

export interface ListsPaneItem {
  slug: string;
  plural: string;
  count: number;
}

/** The Lists tab's list pane (HSA-435): the tabs and one row for each short list. The open list is marked. */
export function ListsPane({ lists }: { lists: ListsPaneItem[] }) {
  const pathname = usePathname();
  return (
    <div className="flex flex-col gap-3 p-4">
      <CatalogueTabs active="lists" />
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
