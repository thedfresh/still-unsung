import Link from "next/link";
import { SMALL_LINK } from "@/components/ui/styles";
import { placeText, publicDate } from "@/lib/data/wording";
import type { ReactNode } from "react";
import { publicHref } from "@/lib/record-links";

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

/**
 * One show in a record page's list of shows: the date, the place and what else the row says.
 * `where` replaces the place line; `details` is a second, small line.
 */
export function ShowLine({
  show,
  where,
  extra,
  details,
}: {
  show: ShowDateFacts & { placeName: string | null; placeCertainty: Parameters<typeof placeText>[1] };
  where?: ReactNode;
  extra?: ReactNode;
  details?: ReactNode;
}) {
  const place = placeText(show.placeName, show.placeCertainty);
  const line = (
    <>
      <span className="font-medium text-ink">
        <ShowDate show={show} />
      </span>
      {where ?? (place && <span className="text-body">{place}</span>)}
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
