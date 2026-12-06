import Link from "next/link";
import { SMALL_LINK, TITLE_LINK } from "@/components/ui/styles";
import { isoDateText, publicDate } from "@/lib/data/wording";
import type { ReactNode } from "react";
import type { PlaceLinePart } from "@/lib/data/labels";
import type { PublicCertainty } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { VenueLine } from "./venue-line";

type ShowDateFacts = { slug: string | null; date: Parameters<typeof publicDate>[0] };

/** A show's date as a link to its page, with the ISO date for a confirmed date. */
export function ShowDate({ show }: { show: ShowDateFacts }) {
  const date = publicDate(show.date);
  const href = publicHref("Show", show.slug);
  const label = date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text;
  return href ? (
    <Link href={href} className={SMALL_LINK}>
      {label}
    </Link>
  ) : (
    label
  );
}

/** A show's date: the quotable `YYYY-MM-DD` form, else the date in words. */
export const showDateText = (show: ShowDateFacts) => isoDateText(show.date) ?? publicDate(show.date).text;

/**
 * A show's date in a table or a fact tile (round 3): the ISO form as a plain title link to the
 * show, at one song when `segmentId` is given. Plain text when the show has no page.
 */
export function ShowDateLink({ show, segmentId }: { show: ShowDateFacts; segmentId?: number }) {
  const href = publicHref("Show", show.slug);
  const iso = publicDate(show.date).iso;
  const label = iso ? <time dateTime={iso}>{showDateText(show)}</time> : showDateText(show);
  if (!href) return label;
  return (
    <Link href={segmentId ? `${href}#segment-${segmentId}` : href} className={`${TITLE_LINK} inline-flex min-h-6 items-center`}>
      {label}
      {segmentId !== undefined && <span className="sr-only">, open the show at this song</span>}
    </Link>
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
