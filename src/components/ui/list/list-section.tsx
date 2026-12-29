import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ui/section-heading";

/**
 * A long list on a record page (the shows of a band, the performances of a song): the heading,
 * the words for an empty list, an optional intro that says how to read the rows, and every row.
 * No standing text (HSA-663): no count, no "provisional" note and no list of what is left out. The
 * list has no pages (HSA-557): a table sorts in the browser (`SortTable`), and cards stay cards.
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
  /** How to read the rows, when the table needs it (the song's muted rows and its gap). */
  intro?: string;
  /** The rows: a sorted table (`SortTable`) or cards. */
  table: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    // The one section that takes the column's whole width: its table or cards use it all.
    <section aria-labelledby={headingId} id={id} className="flex w-full flex-col gap-2">
      <SectionHeading id={headingId} look="band">
        {title}
      </SectionHeading>
      {total === 0 ? (
        <p className="italic text-body">{empty}</p>
      ) : (
        <>
          {intro && <p className="text-small text-body">{intro}</p>}
          {table}
        </>
      )}
    </section>
  );
}
