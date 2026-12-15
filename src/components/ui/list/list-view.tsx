import { Fragment, type ReactNode } from "react";
import { listHref, type ListAddress, type ListQuery } from "@/lib/lists/address";
import type { Page } from "@/lib/lists/pages";
import { Pager } from "./pager";

/** The words under every list whose counts follow the counting rules. */
export const PROVISIONAL = "The counts are provisional: some counting rules are still open.";

/** The words after a list of shows (item 189): which shows it lists, and which it leaves out. */
export const LISTED_SHOWS = "Studio sessions and interviews are listed and marked; they add nothing to song counts. Spurious and canceled shows, and shows Hunter did not play, are not listed.";

/** The words of a year page's intro after the count: which shows it leaves out. */
export const SHOWS_LEFT_OUT = "Spurious and canceled shows, and shows Hunter did not play, are not listed.";

/** The words after a count of shows: which shows do not count. */
export const UNCOUNTED_SHOWS = "Studio sessions and interviews are listed and marked, but not counted. Spurious and canceled shows are not listed.";

/**
 * The body of a list page: the count line, one row per record, and the pages. `count` is the
 * count in words ("No song matches.", "12 songs."). The pages are views of `address`.
 */
export function ListView<T extends { id: number }, Q extends ListQuery>({
  count,
  list,
  row,
  address,
  query,
  label,
}: {
  count: string;
  list: Pick<Page<T>, "rows" | "page" | "pages">;
  row: (row: T) => ReactNode;
  address: ListAddress<Q>;
  query: Q;
  label: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-body">
        {count} {PROVISIONAL}
      </p>
      {list.rows.length > 0 && (
        <ol role="list">
          {list.rows.map((one) => (
            <Fragment key={one.id}>{row(one)}</Fragment>
          ))}
        </ol>
      )}
      <Pager page={list.page} pages={list.pages} href={(page) => listHref(address, { ...query, page })} label={label} />
    </div>
  );
}

/** One row of a list: the record's name, then a small line of facts. */
export function ListRow({ name, children }: { name: ReactNode; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-2">
      <span className="font-medium text-ink">{name}</span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-body">{children}</span>
    </li>
  );
}
