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
 * the date once, in words, as the heading (HSA-413; the breadcrumb keeps the short ISO form), the
 * time line, the venue line, the bill and event line, the facts as pills ("Setlist incomplete: …";
 * never a song count or "Complete setlist") and the view tabs. Every
 * phrase comes from the wording module; the venue line is `VenueLine`.
 */
export function ShowHeader({ show, prev, next, view }: { show: PublicShow; prev: PublicShowLink | null; next: PublicShowLink | null; view: ShowView }) {
  const date = publicDate(show.date);
  const crumb = headingDate(show.date);
  const facts = showFacts(show);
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
          <Breadcrumbs steps={showCrumbs(show.date.dateYear)} current={crumb} className="mb-2" tinted />
          <h1 className="font-display text-hero-phone font-semibold tracking-tight text-ink tabular-nums sm:text-hero">
            {date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text}
          </h1>
          {show.timeText && <p className="mt-2 text-body">{`${show.timeText} show`}</p>}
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
      facts={facts.length > 0 ? <PillList label="At a glance" items={facts.map((fact) => ({ key: fact, content: fact }))} /> : undefined}
    >
      <ViewSwitch slug={show.slug} view={view} />
    </BandHero>
  );
}
