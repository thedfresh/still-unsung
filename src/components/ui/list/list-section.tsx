import type { ReactNode } from "react";
import { HEADING } from "@/components/ui/styles";
import { PROVISIONAL } from "./list-view";

/**
 * A long list on a record page (the shows of a band, the performances of a song): the heading,
 * the words for an empty list, an intro and every row. The intro ends with the note that the
 * counts are provisional. The list has no pages (HSA-557): a table sorts in the browser
 * (`SortTable`), and cards stay cards.
 */
export function ListSection({
  id,
  title,
  total,
  empty,
  intro,
  table,
}: {
  /** The section's id, also its anchor: "shows-section". */
  id: string;
  title: string;
  total: number;
  empty: string;
  intro: string;
  /** The rows: a sorted table (`SortTable`) or cards. */
  table: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section aria-labelledby={headingId} id={id} className="flex flex-col gap-2">
      <h2 id={headingId} className={HEADING}>
        {title}
      </h2>
      {total === 0 ? (
        <p className="italic text-body">{empty}</p>
      ) : (
        <>
          <p className="text-small text-body">
            {intro} {PROVISIONAL}
          </p>
          {table}
        </>
      )}
    </section>
  );
}
