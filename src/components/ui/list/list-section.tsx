import type { ReactNode } from "react";
import { HEADING } from "@/components/ui/styles";
import { pagedHref } from "@/lib/lists/address";
import { publicHref } from "@/lib/record-links";
import { PROVISIONAL } from "./list-view";
import { Pager } from "./pager";

/**
 * A long list on a record page (the shows of a band, the performances of a song): the heading,
 * the words for an empty list, an intro, the rows and the pages. The intro ends with the note
 * that the counts are provisional. The pages link back to this section of the record's page.
 */
export function ListSection({
  id,
  title,
  record,
  total,
  empty,
  intro,
  rows = [],
  table,
  controls,
  page,
  pages,
  label,
  pageHref,
}: {
  /** The section's id, also the anchor of its pages: "shows-section". */
  id: string;
  title: string;
  /** The record whose page holds the list: its type ("Band") and slug. */
  record: { kind: string; slug: string | null };
  total: number;
  empty: string;
  intro: string;
  /** The rows of a plain list, one `<li>` each. */
  rows?: ReactNode[];
  /** A table in place of the list (a song's performances, `DataTable`). */
  table?: ReactNode;
  /** Controls between the intro and the rows (a checkbox link, a sort link). */
  controls?: ReactNode;
  page: number;
  pages: number;
  label: string;
  /** The address of a page, when the section's view has parameters of its own (a song page's checkbox). */
  pageHref?: (page: number) => string;
}) {
  const headingId = `${id}-heading`;
  const path = publicHref(record.kind, record.slug) ?? "";
  return (
    <section aria-labelledby={headingId} id={id} className="flex flex-col gap-2">
      <h2 id={headingId} className={HEADING}>
        {title}
      </h2>
      {controls}
      {total === 0 ? (
        <p className="italic text-body">{empty}</p>
      ) : (
        <>
          <p className="text-small text-body">
            {intro} {PROVISIONAL}
          </p>
          {table ?? <ol role="list">{rows}</ol>}
          <Pager page={page} pages={pages} href={pageHref ?? ((n) => pagedHref(path, n, id))} label={label} />
        </>
      )}
    </section>
  );
}
