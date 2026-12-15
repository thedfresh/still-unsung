import Link from "next/link";
import { SMALL_LINK, TITLE_LINK } from "@/components/ui/styles";
import { dateWithTime, listDateText, publicDate, publicDateMark } from "@/lib/data/wording";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import type { ReactNode } from "react";
import type { PlaceLinePart } from "@/lib/data/labels";
import type { PublicCertainty } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { VenueLine } from "./venue-line";

type ShowDateFacts = { slug: string | null; date: Parameters<typeof publicDate>[0]; timeText?: string | null };

/** A show's date as a link to its page, with the ISO date for a confirmed date. */
export function ShowDate({ show }: { show: ShowDateFacts }) {
  const date = publicDateMark(show.date);
  const href = publicHref("Show", show.slug);
  const text = dateWithTime(date.text, show.timeText);
  const label = date.iso ? <time dateTime={date.iso}>{text}</time> : text;
  const mark = <UncertainMark doubt={date.doubt} />;
  return href ? (
    <>
      <Link href={href} className={SMALL_LINK}>
        {label}
      </Link>
      {mark}
    </>
  ) : (
    <>
      {label}
      {mark}
    </>
  );
}

/** A show's date as text: the quotable `YYYY-MM-DD` form, else the date in words. */
export function showDateText(show: Pick<ShowDateFacts, "date" | "timeText">): string {
  return dateWithTime(listDateText(show.date) ?? publicDate(show.date).text, show.timeText);
}

/**
 * A show's date in a table, with the show type under it when the show does not count ("Studio
 * Session", item 189). The type comes from the read; null for a counted show.
 */
export function ShowDateKind({ show, kind }: { show: ShowDateFacts; kind: string | null }) {
  if (!kind) return <ShowDateLink show={show} />;
  return (
    <span className="flex flex-col">
      <ShowDateLink show={show} />
      <span className="text-small font-semibold text-ink">{kind}</span>
    </span>
  );
}

/**
 * A show's date in a table (round 3): the quotable `YYYY-MM-DD` form, else the date in words, as a
 * plain title link to the top of the show page. Plain text when the show has no page.
 */
export function ShowDateLink({ show }: { show: ShowDateFacts }) {
  const href = publicHref("Show", show.slug);
  const date = publicDateMark(show.date);
  const text = dateWithTime(listDateText(show.date) ?? date.text, show.timeText);
  const label = date.iso ? <time dateTime={date.iso}>{text}</time> : text;
  const mark = <UncertainMark doubt={date.doubt} />;
  return (
    <span>
      {href ? (
        <Link href={href} className={`${TITLE_LINK} inline-flex min-h-6 items-center`}>
          {label}
        </Link>
      ) : (
        label
      )}
      {mark}
    </span>
  );
}

/**
 * One show in a record page's list of shows: the date, the place line ("Venue, Town, ST") and what
 * else the row says. `details` is a second, small line.
 */
export function ShowLine({
  show,
  extra,
  details,
  currentPlaceSlug,
}: {
  show: ShowDateFacts & { placeLine: readonly PlaceLinePart[]; placeCertainty: PublicCertainty };
  extra?: ReactNode;
  details?: ReactNode;
  /** The place page the list is on: its part of the line is plain text. */
  currentPlaceSlug?: string;
}) {
  const line = (
    <>
      <span className="font-medium text-ink">
        <ShowDate show={show} />
      </span>
      <VenueLine line={show.placeLine} certainty={show.placeCertainty} className="text-body" currentSlug={currentPlaceSlug} />
      {extra}
    </>
  );
  if (!details) return <li className="flex flex-wrap items-baseline gap-x-2 border-b border-line py-2">{line}</li>;
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-2">
      <span className="flex flex-wrap items-baseline gap-x-2">{line}</span>
      <span className="text-small text-body">{details}</span>
    </li>
  );
}
