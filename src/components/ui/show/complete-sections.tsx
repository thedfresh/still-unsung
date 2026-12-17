import Link from "next/link";
import type { ReactNode } from "react";
import { PublicText } from "@/components/ui/public-text";
import { SMALL_LINK } from "@/components/ui/styles";
import type { MorePublicShows, PublicShow, PublicShowLink } from "@/lib/data/public/show-types";
import type { SameEvent } from "@/lib/data/shows/same-event";
import {
  MORE_SHOWS_WORDS,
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
import { AlsoAt, LinkOrText, hasOtherEventShows } from "./also-at";
import { ShowPart } from "./show-sections";
import { NoteTexts, hasNoteTexts } from "./show-view-sections";

/**
 * The show's facts that are not its identity, one line each: the billing name, the bill, Hunter's
 * part or absence, and why a setlist is incomplete. They left the header (HSA-567). The Complete
 * view leaves the bill out (`withBill`): On stage names it (HSA-568).
 */
function aboutFacts(show: PublicShow, withBill = true): string[] {
  return [
    show.billedAs ? `Billed as: ${show.billedAs}` : null,
    withBill ? showBillWords(show) : null,
    hunterAbsentNote(show.hunterAbsent),
    hunterPartNote(show.hunterCertainty),
    ...showFacts(show),
  ].filter((fact): fact is string => fact !== null);
}

/** The show's facts as a list, one per line (`aboutFacts`); nothing when it has none. The Verbose and Sources views show it above their table. */
export function AboutFacts({ show, withBill = true }: { show: PublicShow; withBill?: boolean }) {
  const facts = aboutFacts(show, withBill);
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
 * About this show (Complete view, HSA-567, HSA-568): the show's facts (not the bill: On stage
 * names it), its page text, then its notes and its sets' notes. Nothing when the show has none of them.
 */
export function AboutShow({ show, sets }: { show: PublicShow; sets: SetlistSet[] }) {
  if (aboutFacts(show, false).length === 0 && !show.pageText && !hasNoteTexts(show.notes, sets)) return null;
  return (
    <ShowPart id="about-show" title={SHOW_SECTION_TITLES.about} card={false}>
      <div className="flex flex-col gap-3">
        <AboutFacts show={show} withBill={false} />
        {show.pageText ? <PublicText source={show.pageText} /> : null}
        <NoteTexts notes={show.notes} sets={sets} />
      </div>
    </ShowPart>
  );
}

/** One linked show of More shows: its date (and time), and its place unless the group names it. */
function MoreLink({ lead, show, withPlace }: { lead?: string; show: PublicShowLink; withPlace: boolean }) {
  return (
    <li>
      {lead && <span className="text-body">{lead}: </span>}
      <LinkOrText href={publicHref("Show", show.slug)} text={withPlace ? show.label : show.date} />
    </li>
  );
}

/** One small group of More shows: its heading, then its links. Nothing when it has no link. */
function MoreGroup({ title, children }: { title: string; children: ReactNode[] }) {
  if (children.every((child) => !child)) return null;
  return (
    <div>
      <h3 className="text-small font-semibold text-ink">{title}</h3>
      <ul role="list" className="mt-1 flex flex-col gap-1">
        {children}
      </ul>
    </div>
  );
}

/** The previous and the next show of one group, each with its lead. */
function stepLinks(steps: MorePublicShows["place"], withPlace: boolean): ReactNode[] {
  return [
    steps.prev && <MoreLink key="prev" lead={MORE_SHOWS_WORDS.previous} show={steps.prev} withPlace={withPlace} />,
    steps.next && <MoreLink key="next" lead={MORE_SHOWS_WORDS.next} show={steps.next} withPlace={withPlace} />,
  ];
}

/**
 * More shows (HSA-568): the other shows on the same date, the previous and next show at the
 * place and by the band, then the other shows of the show's event. Each link names a show by its
 * date (and time) and place, never by a song count. The Verbose and Sources views pass no `more`:
 * they show the event's shows only. Nothing when there is no link.
 */
export function MoreShows({
  event,
  year,
  more = null,
  placeName = null,
  bandName = null,
}: {
  event: SameEvent | null;
  year: number | null;
  more?: MorePublicShows | null;
  placeName?: string | null;
  bandName?: string | null;
}) {
  const groups = more
    ? [
        <MoreGroup key="date" title={MORE_SHOWS_WORDS.sameDate}>
          {more.sameDate.map((show) => (
            <MoreLink key={show.slug} show={show} withPlace />
          ))}
        </MoreGroup>,
        placeName ? (
          <MoreGroup key="place" title={MORE_SHOWS_WORDS.atPlace(placeName)}>
            {stepLinks(more.place, false)}
          </MoreGroup>
        ) : null,
        bandName ? (
          <MoreGroup key="band" title={MORE_SHOWS_WORDS.byBand(bandName)}>
            {stepLinks(more.band, true)}
          </MoreGroup>
        ) : null,
      ]
    : [];
  const hasLinks = more !== null && (more.sameDate.length > 0 || (placeName && (more.place.prev || more.place.next)) || (bandName && (more.band.prev || more.band.next)));
  if (!hasLinks && !hasOtherEventShows(event)) return null;
  return (
    <ShowPart id="more-shows" title={SHOW_SECTION_TITLES.moreShows} card={false}>
      <div className="flex flex-col gap-3">
        {groups}
        <AlsoAt event={event} year={year} />
      </div>
    </ShowPart>
  );
}

/**
 * The journal's place in the Complete view (HSA-568): Hunter's journal entries about the show. The
 * archive holds no journal data yet, so the page passes none and the section shows nothing; it
 * shows only when there is an entry.
 */
export interface JournalEntry {
  id: number;
  title: string;
  href: string | null;
}

export function Journal({ entries }: { entries: JournalEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <ShowPart id="journal" title={SHOW_SECTION_TITLES.journal} card={false}>
      <ul role="list" className="flex flex-col gap-1">
        {entries.map((entry) => (
          <li key={entry.id}>
            <LinkOrText href={entry.href} text={entry.title} />
          </li>
        ))}
      </ul>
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
