import Link from "next/link";
import type { PublicPerformance, PublicPerformances } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { gapText, placeText, publicDate } from "@/lib/data/wording";
import { ListSection } from "@/components/ui/list/list-section";
import { LINK, SMALL_LINK } from "@/components/ui/styles";

/** The song next to a performance: a link to its page when it has one. */
function Side({ label, side }: { label: string; side: PublicPerformance["before"] }) {
  if (!side) return null;
  return (
    <span>
      {label}{" "}
      {side.href ? (
        <Link href={side.href} className={SMALL_LINK}>
          {side.title}
        </Link>
      ) : (
        side.title
      )}
    </span>
  );
}

/** One performance: the show (linked at that song), the songs on each side and the gap. */
function Row({ row }: { row: PublicPerformance }) {
  const date = publicDate(row.show.date);
  const place = placeText(row.show.placeName, row.show.placeCertainty);
  const show = publicHref("Show", row.show.slug);
  const label = date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text;
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-2 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4">
      <span className="font-medium text-ink">
        {show ? (
          <Link href={`${show}#segment-${row.segmentId}`} className={LINK}>
            {label}
            <span className="sr-only">, open the show at this song</span>
          </Link>
        ) : (
          label
        )}
        {place && <span className="font-normal text-body">, {place}</span>}
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-body">
        <Side label="After" side={row.before} />
        <Side label="Before" side={row.after} />
        <span>{gapText(row.gap)}</span>
      </span>
    </li>
  );
}

/**
 * Every time the song was played (A3.3), one row per show in date order, by the counting rules.
 * The gap counts the shows in between; its rule is still open, so the section says so.
 */
export function Performances({ plays, slug }: { plays: PublicPerformances; slug: string }) {
  return (
    <ListSection
      id="performances-section"
      title="Every time played"
      record={{ kind: "Work", slug }}
      total={plays.total}
      empty="The archive records no performance of this song yet."
      intro={`One line per show. Fragments, teases and aborted starts are not counted. A gap is the number of shows in the archive since the song was last played.`}
      rows={plays.rows.map((row) => (
        <Row key={row.show.id} row={row} />
      ))}
      page={plays.page}
      pages={plays.pages}
      label="Pages of performances"
    />
  );
}
