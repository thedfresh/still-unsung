import Link from "next/link";
import { BandHero } from "@/components/ui/band-hero";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { EditLink } from "@/components/ui/edit-link";
import { island } from "@/components/ui/island";
import { VenueLine } from "@/components/ui/list/venue-line";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicShow, PublicShowLink } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { periodPath, yearPeriod } from "@/lib/shows/period";
import type { ShowView } from "@/lib/shows/show-views";
import { dateMarkWords, dateWithTime, publicDateMark, showTypeNote } from "@/lib/data/wording";
import { ShowNeighbours } from "./show-neighbours";
import { ViewSwitch } from "./view-switch";

const ShowEditLink = island("edit-link", EditLink);

/**
 * The header of the show page (HSA-567, direction C): the band hero at full width, with the show's
 * identity only. Previous and next show as pills at the top; then the band (and the show type
 * when it is not the usual one) with the edit link, the status badge of a show that did not take
 * place, the date as the heading in the serif with its label ("Early", "Late"), the place, the scheduled time on a line of its own, and the event name (HSA-570). A doubtful date or place has
 * the "?" mark; the date's mark also says a doubt that the show took place. No facts, notes
 * or section pills: they live in the page's sections. Every phrase comes from the wording module.
 */
export function ShowHeader({ show, prev, next, view }: { show: PublicShow; prev: PublicShowLink | null; next: PublicShowLink | null; view: ShowView }) {
  const date = publicDateMark(show.date);
  const { label, clock } = show.timeParts;
  // A clock time that an imported date ends with goes: the time has a line of its own.
  const dateText = dateWithTime(date.text, null);
  const year = show.date.dateYear;
  const yearText = year === null ? "" : String(year);
  const yearLinked =
    year !== null && dateText.startsWith(yearText) ? (
      <>
        <Link href={periodPath(yearPeriod(year))} className="underline-offset-4 hover:underline focus-visible:underline" data-show-year-link>
          {yearText}
        </Link>
        {dateText.slice(yearText.length)}
      </>
    ) : (
      dateText
    );
  return (
    <BandHero
      theme={bandThemeClass(show.band)}
      band={show.band?.name ?? "Robert Hunter"}
      // The band name links to the band page when the band has one (HSA-254).
      bandHref={publicHref("Band", show.band?.slug)}
      kind={showTypeNote(show.showType)}
      top={<ShowNeighbours prev={prev} next={next} where="top" />}
      actions={<ShowEditLink type="Show" id={show.id} />}
      heading={
        <div className="flex flex-col">
          {show.statusWords && (
            <p className="mb-1" data-show-status>
              <span className="inline-block rounded-control bg-danger-tint px-1.5 text-small font-semibold text-danger-dark first-letter:uppercase">
                {show.statusWords}
              </span>
              <UncertainMark doubt={show.statusDoubt} />
            </p>
          )}
          <h1 className="font-display text-hero-phone font-semibold tracking-tight text-ink tabular-nums sm:text-hero">
            {/* The year is the link back to the year's page: no new row or button. */}
            {date.iso ? <time dateTime={date.iso}>{yearLinked}</time> : yearLinked}
            {label && <span className="font-normal text-body">{` (${label})`}</span>}
            <UncertainMark doubt={dateMarkWords(date.doubt, show)} />
          </h1>
          {show.placeLine.length > 0 && (
            <p className="mt-1 text-setlist leading-snug text-ink sm:text-show-heading" data-show-place>
              <VenueLine line={show.placeLine} certainty={show.placeCertainty} quietLinks />
            </p>
          )}
          {clock && <p className="text-body" data-show-time>{`Scheduled time: ${clock}`}</p>}
          {/* An event has no page of its own (item 147), so the line is plain text (CONVENTIONS section 14). */}
          {show.event && <p className="text-body" data-show-event>{show.event}</p>}
        </div>
      }
    >
      <ViewSwitch slug={show.slug} view={view} />
    </BandHero>
  );
}
