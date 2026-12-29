import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ui/section-heading";

/**
 * A long list on a record page (the shows of a band, the performances of a song): the heading,
 * the words for an empty list, an optional short line beside the heading that says how to read a
 * column, and every row.
 * No standing text (HSA-663): no count, no "provisional" note and no list of what is left out. The
 * list has no pages (HSA-557): a table sorts in the browser (`SortTable`), and cards stay cards.
 */
export function ListSection({
  id,
  title,
  total,
  empty,
  aside,
  fit = false,
  table,
}: {
  /** The section's id, also its anchor: "shows-section". */
  id: string;
  title: string;
  total: number;
  empty: string;
  /** One short line beside the heading on how to read a column, when the table needs it (the song's Gap). Not on a phone, where the rows have no columns. */
  aside?: string;
  /** True: from a tablet up, the section is only as wide as its table needs (a town's shows, HSA-665), never wider than the column. */
  fit?: boolean;
  /** The rows: a sorted table (`SortTable`) or cards. */
  table: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    // The one section that takes the column's whole width, unless it fits its table: its table or cards use it all.
    <section aria-labelledby={headingId} id={id} className={`flex ${fit ? "w-full sm:w-fit" : "w-full"} flex-col gap-2`}>
      {aside ? (
        <div className="flex flex-wrap items-baseline gap-x-3">
          <div className="min-w-48 flex-1">
            <SectionHeading id={headingId} look="band">
              {title}
            </SectionHeading>
          </div>
          {total > 0 && <p className="mb-3.5 text-small text-body max-sm:hidden">{aside}</p>}
        </div>
      ) : (
        <SectionHeading id={headingId} look="band">
          {title}
        </SectionHeading>
      )}
      {total === 0 ? (
        <p className="italic text-body">{empty}</p>
      ) : (
        table
      )}
    </section>
  );
}
