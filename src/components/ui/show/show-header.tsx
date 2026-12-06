import Link from "next/link";
import { BandHero } from "@/components/ui/band-hero";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { EditLink } from "@/components/ui/edit-link";
import { VenueLine } from "@/components/ui/list/venue-line";
import { PillList } from "@/components/ui/pill";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicShow, PublicShowLink } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { showCrumbs, type ShowView } from "@/lib/shows/show-views";
import { headingDate, hunterAbsentNote, hunterPartNote, publicDate, showBillLine, showFacts, showTypeNote } from "@/lib/data/wording";
import { ViewSwitch } from "./view-switch";

const NAV_PILL =
  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-paper px-3.5 text-small font-medium text-body shadow-card hover:border-band-bar hover:text-ink";

/** Previous and next show in date order, as pills. A missing neighbour is plain text, not a dead link. */
function Neighbours({ prev, next }: { prev: PublicShowLink | null; next: PublicShowLink | null }) {
  return (
    <nav aria-label="Neighbouring shows" className="flex gap-2">
      {prev ? (
        <Link href={publicHref("Show", prev.slug) ?? "/"} rel="prev" className={NAV_PILL}>
          <span aria-hidden="true">‹</span> Previous show
        </Link>
      ) : (
        <span className="inline-flex h-9 items-center px-2 text-small text-body">No earlier show</span>
      )}
      {next ? (
        <Link href={publicHref("Show", next.slug) ?? "/"} rel="next" className={NAV_PILL}>
          Next show <span aria-hidden="true">›</span>
        </Link>
      ) : (
        <span className="inline-flex h-9 items-center px-2 text-small text-body">No later show</span>
      )}
    </nav>
  );
}

/**
 * The header of the show page (round 3): the band hero at full width. It holds the band and the
 * show type when it is not the usual one, previous and next, the breadcrumb (`showCrumbs`, HSA-397),
 * the ISO date in the heading serif
 * with the date in words under it, the venue line, the bill and event line, the facts as pills
 * (the count of songs, "Setlist incomplete: …"; never "Complete setlist") and the view tabs. Every
 * phrase comes from the wording module; the venue line is `VenueLine`.
 */
export function ShowHeader({ show, prev, next, view }: { show: PublicShow; prev: PublicShowLink | null; next: PublicShowLink | null; view: ShowView }) {
  const date = publicDate(show.date);
  const heading = headingDate(show.date);
  const billLine = showBillLine(show);
  const lines = [
    show.billedAs ? `Billed as: ${show.billedAs}` : null,
    show.statusWords ? `Status: ${show.statusWords}` : null,
    hunterAbsentNote(show.hunterAbsent),
    hunterPartNote(show.hunterCertainty),
  ].filter((line): line is string => line !== null);
  return (
    <BandHero
      theme={bandThemeClass(show.band)}
      band={show.band?.name ?? "Robert Hunter"}
      // The band name links to the band page when the band has one (HSA-254).
      bandHref={publicHref("Band", show.band?.slug)}
      kind={showTypeNote(show.showType)}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Neighbours prev={prev} next={next} />
          <EditLink type="Show" id={show.id} />
        </div>
      }
      heading={
        <div className="flex flex-col">
          <Breadcrumbs steps={showCrumbs(show.date.dateYear)} current={heading} className="mb-2" tinted />
          <h1 className="font-display text-hero-phone font-semibold tracking-tight text-ink tabular-nums sm:text-hero">
            {date.iso ? <time dateTime={date.iso}>{heading}</time> : heading}
          </h1>
          {(heading !== date.text || show.timeText) && (
            <p className="mt-2 text-body">
              {heading !== date.text ? date.text : null}
              {heading !== date.text && show.timeText ? " · " : null}
              {show.timeText ? `${show.timeText} show` : null}
            </p>
          )}
          {show.placeLine.length > 0 && (
            <p className="mt-3 font-display text-lead text-ink sm:text-section">
              <VenueLine line={show.placeLine} certainty={show.placeCertainty} display />
            </p>
          )}
          {/* An event has no page of its own (item 147), so the line is plain text (CONVENTIONS section 14). */}
          {billLine && <p className="mt-2 text-body">{billLine}</p>}
          {lines.map((line) => (
            <p key={line} className="mt-1 text-small font-medium text-ink">
              {line}
            </p>
          ))}
        </div>
      }
      facts={<PillList label="At a glance" items={showFacts(show).map((fact) => ({ key: fact, content: fact }))} />}
    >
      <ViewSwitch slug={show.slug} view={view} />
    </BandHero>
  );
}
