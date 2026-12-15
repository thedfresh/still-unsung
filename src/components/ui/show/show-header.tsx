import { BandHero } from "@/components/ui/band-hero";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import type { ReactNode } from "react";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { EditLink } from "@/components/ui/edit-link";
import { VenueLine } from "@/components/ui/list/venue-line";
import { PillList } from "@/components/ui/pill";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicShow, PublicShowLink } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { showCrumbs, type ShowView } from "@/lib/shows/show-views";
import { headingDate, hunterAbsentNote, hunterPartNote, publicCertaintyWords, publicDateMark, showBillLine, showFacts, showTypeNote } from "@/lib/data/wording";
import { ShowNeighbours } from "./show-neighbours";
import { ViewSwitch } from "./view-switch";

/**
 * The header of the show page (round 3): the band hero at full width. It holds the band and the
 * show type when it is not the usual one, previous and next, the breadcrumb (`showCrumbs`, HSA-397),
 * the date once, in words, as the heading (HSA-413; the breadcrumb keeps the short ISO form), the
 * time line, the venue line, the bill and event line, the facts as pills ("Setlist incomplete: …";
 * never a song count or "Complete setlist") and the view tabs. Every
 * phrase comes from the wording module; the venue line is `VenueLine`.
 */
export function ShowHeader({ show, prev, next, view }: { show: PublicShow; prev: PublicShowLink | null; next: PublicShowLink | null; view: ShowView }) {
  const date = publicDateMark(show.date);
  const crumb = headingDate(show.date);
  const facts = showFacts(show);
  const billLine = showBillLine(show);
  const status = show.statusWords ? (
    <>
      Status: {show.statusWords}
      <UncertainMark doubt={publicCertaintyWords(show.statusCertainty)} />
    </>
  ) : null;
  const lines: { key: string; content: ReactNode }[] = [
    { key: "billed", content: show.billedAs ? `Billed as: ${show.billedAs}` : null },
    { key: "status", content: status },
    { key: "absent", content: hunterAbsentNote(show.hunterAbsent) },
    { key: "part", content: hunterPartNote(show.hunterCertainty) },
  ].filter((line) => line.content !== null);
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
          <Breadcrumbs steps={showCrumbs(show.date.dateYear)} current={crumb} className="mb-2" tinted />
          <h1 className="font-display text-hero-phone font-semibold tracking-tight text-ink tabular-nums sm:text-hero">
            {date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text}
            <UncertainMark doubt={date.doubt} />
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
            <p key={line.key} className="mt-1 text-small font-medium text-ink">
              {line.content}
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
