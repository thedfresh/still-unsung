import { BandHero } from "@/components/ui/band-hero";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { EditLink } from "@/components/ui/edit-link";
import { VenueLine } from "@/components/ui/list/venue-line";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicShow, PublicShowLink } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { showCrumbs, type ShowView } from "@/lib/shows/show-views";
import { headingDate, publicCertaintyWords, publicDateMark, showEventLine, showTypeNote } from "@/lib/data/wording";
import { ShowNeighbours } from "./show-neighbours";
import { ViewSwitch } from "./view-switch";

/**
 * The header of the show page (HSA-567, direction C): the band hero at full width, with the show's
 * identity only. Previous and next show as pills at the top; then the band (and the show type
 * when it is not the usual one), the breadcrumb (`showCrumbs`, HSA-397), the date as the heading
 * in the serif, the place and the time, and the event name. A doubtful date or place says
 * "(not certain)" in quiet words. A show that did not take place says its status. No facts, notes
 * or section pills: they live in the page's sections. Every phrase comes from the wording module.
 */
export function ShowHeader({ show, prev, next, view }: { show: PublicShow; prev: PublicShowLink | null; next: PublicShowLink | null; view: ShowView }) {
  const date = publicDateMark(show.date);
  const event = showEventLine(show);
  return (
    <BandHero
      theme={bandThemeClass(show.band)}
      band={show.band?.name ?? "Robert Hunter"}
      // The band name links to the band page when the band has one (HSA-254).
      bandHref={publicHref("Band", show.band?.slug)}
      kind={showTypeNote(show.showType)}
      actions={
        <div className="flex w-full min-w-0 items-center gap-2">
          <ShowNeighbours prev={prev} next={next} where="top" />
          <EditLink type="Show" id={show.id} />
        </div>
      }
      heading={
        <div className="flex flex-col">
          <Breadcrumbs steps={showCrumbs(show.date.dateYear)} current={headingDate(show.date)} className="mb-2" tinted />
          <h1 className="font-display text-hero-phone font-semibold tracking-tight text-ink tabular-nums sm:text-hero">
            {date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text}
            <UncertainMark doubt={date.doubt} quiet />
          </h1>
          {(show.placeLine.length > 0 || show.timeText) && (
            <p className="mt-2 text-lead text-ink" data-show-place>
              <VenueLine line={show.placeLine} certainty={show.placeCertainty} quietDoubt />
              {show.timeText && (
                <span className="text-body">
                  {show.placeLine.length > 0 && " · "}
                  {`${show.timeText} show`}
                </span>
              )}
            </p>
          )}
          {/* An event has no page of its own (item 147), so the line is plain text (CONVENTIONS section 14). */}
          {event && <p className="mt-1 text-body">{event}</p>}
          {show.statusWords && (
            <p className="mt-2 text-small font-semibold text-ink" data-show-status>
              Status: {show.statusWords}
              <UncertainMark doubt={publicCertaintyWords(show.statusCertainty)} quiet />
            </p>
          )}
        </div>
      }
    >
      <ViewSwitch slug={show.slug} view={view} />
    </BandHero>
  );
}
