import Link from "next/link";
import { PublicText } from "@/components/ui/public-text";
import { SMALL_LINK } from "@/components/ui/styles";
import type { PublicShow, PublicShowLink } from "@/lib/data/public/show-types";
import type { SameEvent } from "@/lib/data/shows/same-event";
import {
  NEARBY_LEAD,
  NO_SETLIST_LINE,
  SHOW_SECTION_TITLES,
  hunterAbsentNote,
  hunterPartNote,
  placeShowsLink,
  showBillWords,
  showFacts,
  yearShowsLink,
} from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";
import { periodPath, yearPeriod } from "@/lib/shows/period";
import type { SetlistSet } from "@/lib/shows/setlist";
import { AlsoAt, hasOtherEventShows } from "./also-at";
import { ShowPart } from "./show-sections";
import { NoteTexts, hasNoteTexts } from "./show-view-sections";

/**
 * The show's facts that are not its identity, one line each: the billing name, the bill, Hunter's
 * part or absence, and why a setlist is incomplete. They left the header (HSA-567).
 */
function aboutFacts(show: PublicShow): string[] {
  return [
    show.billedAs ? `Billed as: ${show.billedAs}` : null,
    showBillWords(show),
    hunterAbsentNote(show.hunterAbsent),
    hunterPartNote(show.hunterCertainty),
    ...showFacts(show),
  ].filter((fact): fact is string => fact !== null);
}

/** The show's facts as a list, one per line (`aboutFacts`); nothing when it has none. The Verbose and Sources views show it above their table. */
export function AboutFacts({ show }: { show: PublicShow }) {
  const facts = aboutFacts(show);
  if (facts.length === 0) return null;
  return (
    <ul role="list" data-show-facts className="flex flex-col gap-1 text-body">
      {facts.map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  );
}

/**
 * About this show (Complete view, HSA-567): the show's facts, its page text, then its notes and
 * its sets' notes. Nothing when the show has none of them.
 */
export function AboutShow({ show, sets }: { show: PublicShow; sets: SetlistSet[] }) {
  if (aboutFacts(show).length === 0 && !show.pageText && !hasNoteTexts(show.notes, sets)) return null;
  return (
    <ShowPart id="about-show" title={SHOW_SECTION_TITLES.about} card={false}>
      <div className="flex flex-col gap-3">
        <AboutFacts show={show} />
        {show.pageText ? <PublicText source={show.pageText} /> : null}
        <NoteTexts notes={show.notes} sets={sets} />
      </div>
    </ShowPart>
  );
}

/** More shows (Complete view): the other shows of the show's event. Nothing when there are none. */
export function MoreShows({ event, year }: { event: SameEvent | null; year: number | null }) {
  if (!hasOtherEventShows(event)) return null;
  return (
    <ShowPart id="more-shows" title={SHOW_SECTION_TITLES.moreShows} card={false}>
      <AlsoAt event={event} year={year} />
    </ShowPart>
  );
}

/**
 * The setlist's place on a show with no setlist (HSA-567): one sentence, said once, then links to
 * the shows near it: the previous and next show, the shows of its year and of its venue. A show that
 * did not take place (the header says its status) gets the links only: the sentence would suggest
 * that it took place.
 */
export function NoSetlist({ show, prev, next }: { show: PublicShow; prev: PublicShowLink | null; next: PublicShowLink | null }) {
  const venue = show.placeLine.find((part) => part.slug);
  const links = [
    prev ? { key: "prev", href: publicHref("Show", prev.slug), text: `‹ ${prev.label}` } : null,
    next ? { key: "next", href: publicHref("Show", next.slug), text: `${next.label} ›` } : null,
    show.date.dateYear !== null ? { key: "year", href: periodPath(yearPeriod(show.date.dateYear)), text: yearShowsLink(show.date.dateYear) } : null,
    venue ? { key: "place", href: publicHref("Place", venue.slug), text: placeShowsLink(venue.name) } : null,
  ].filter((link): link is { key: string; href: string; text: string } => link !== null && Boolean(link.href));
  return (
    <div className="flex flex-col gap-2" data-no-setlist>
      {!show.statusWords && <p className="text-body">{NO_SETLIST_LINE}</p>}
      {links.length > 0 && (
        <p className="text-small text-body">
          {NEARBY_LEAD}{" "}
          {links.map((link, i) => (
            <span key={link.key}>
              {i > 0 && " · "}
              <Link href={link.href} className={SMALL_LINK}>
                {link.text}
              </Link>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
