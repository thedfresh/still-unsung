import Link from "next/link";
import { PublicText } from "@/components/ui/public-text";
import { LINK, SMALL_LINK } from "@/components/ui/styles";
import type { CreditPart, SourcesBoxLine } from "@/lib/shows/sources-box";
import type { MorePublicShows, PublicShow } from "@/lib/data/public/show-types";
import type { SameEvent } from "@/lib/data/shows/same-event";
import {
  MORE_SHOWS_WORDS,
  NO_SETLIST_LINE,
  OUTSIDE_LINK_NOTE,
  SHOW_SECTION_TITLES,
  hunterAbsentNote,
  hunterPartNote,
  showBillWords,
  showFacts,
} from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";
import { AlsoAt, LinkOrText, hasOtherEventShows } from "./also-at";
import { ShowPart } from "./show-sections";
import { NoteTexts } from "./show-view-sections";

/**
 * The show's facts that are not its identity, one line each: the billing name, the bill, Hunter's
 * part or absence, and why a setlist is incomplete. They left the header (HSA-567). The Complete
 * view leaves the bill out (`withBill`): On stage names it (HSA-568).
 */
function aboutFacts(show: PublicShow, withBill = true, withIncomplete = true): string[] {
  return [
    show.billedAs ? `Billed as: ${show.billedAs}` : null,
    withBill ? showBillWords(show) : null,
    hunterAbsentNote(show.hunterAbsent),
    hunterPartNote(show.hunterCertainty),
    ...(withIncomplete ? showFacts(show) : []),
  ].filter((fact): fact is string => fact !== null);
}

/** The show's facts as a list, one per line (`aboutFacts`); nothing when it has none. The Verbose and Sources views show it above their table. */
export function AboutFacts({ show, withBill = true, withIncomplete = true }: { show: PublicShow; withBill?: boolean; withIncomplete?: boolean }) {
  const facts = aboutFacts(show, withBill, withIncomplete);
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
 * names it; not why a setlist is incomplete: the set's own line says it, HSA-577), its page text, then its notes.
 * A set's notes sit under the set (HSA-582). Nothing when the show has none of them.
 */
export function AboutShow({ show }: { show: PublicShow }) {
  if (aboutFacts(show, false, false).length === 0 && !show.pageText && show.notes.length === 0) return null;
  return (
    <ShowPart id="about-show" title={SHOW_SECTION_TITLES.about} card={false}>
      <div className="flex flex-col gap-3">
        <AboutFacts show={show} withBill={false} withIncomplete={false} />
        {show.pageText ? <PublicText source={show.pageText} /> : null}
        <NoteTexts notes={show.notes} />
      </div>
    </ShowPart>
  );
}

/** One piece of a credit: a person's page, an outside page (the post, the GDSets page), or plain words. */
function CreditPiece({ part }: { part: CreditPart }) {
  if (!part.href) return <>{part.text}</>;
  if (part.href.startsWith("/")) return <LinkOrText href={part.href} text={part.text} />;
  return (
    <a href={part.href} rel="noopener noreferrer" className={LINK}>
      {part.text}
      <span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
      <span aria-hidden="true"> ↗</span>
    </a>
  );
}

/**
 * The Sources box (HSA-634): where the show's facts come from, in one to three short lines
 * (`buildSourcesBox`). One source for everything is one line with no label. Nothing when the show
 * has no source.
 */
export function SourcesBox({ lines }: { lines: SourcesBoxLine[] }) {
  if (lines.length === 0) return null;
  return (
    <ShowPart id="sources-box" title={SHOW_SECTION_TITLES.sourcesBox} card={false}>
      <ul role="list" data-sources-box className="flex flex-col gap-1 text-body">
        {lines.map((line) => (
          <li key={line.label ?? "all"} className="break-words">
            {line.label && <span className="font-semibold text-ink">{line.label}: </span>}
            {line.credits.map((credit, i) => (
              <span key={credit.key}>
                {i > 0 && " · "}
                {credit.parts.map((part, j) => (
                  <CreditPiece key={j} part={part} />
                ))}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </ShowPart>
  );
}

/** The other shows of the show's event, for the Verbose and Sources views (HSA-568). Nothing when there are none. */
export function EventShows({ event, year }: { event: SameEvent | null; year: number | null }) {
  if (!hasOtherEventShows(event)) return null;
  return (
    <ShowPart id="more-shows" title={SHOW_SECTION_TITLES.moreShows} card={false}>
      <AlsoAt event={event} year={year} />
    </ShowPart>
  );
}

/**
 * More shows (HSA-568, direction C, HSA-570): the other shows on the same date, each by its date
 * (and time) and place, never by a song count; then two links, to the show's place page and band
 * page, with how many shows each counts. The Verbose and Sources views show the event's other
 * shows instead (`AlsoAt`). Nothing when there is no link.
 */
export function MoreShows({ show, more }: { show: PublicShow; more: MorePublicShows | null }) {
  if (!more) return null;
  const venue = show.placeLine[0];
  const placeHref = venue ? publicHref("Place", venue.slug) : null;
  const bandHref = show.band ? publicHref("Band", show.band.slug) : null;
  const counts = [
    venue && placeHref && more.placeShows ? { href: placeHref, text: MORE_SHOWS_WORDS.atPlace(more.placeShows, venue.name) } : null,
    show.band && bandHref && more.bandShows ? { href: bandHref, text: MORE_SHOWS_WORDS.byBand(more.bandShows, show.band.name) } : null,
  ].filter((link): link is { href: string; text: string } => link !== null);
  if (more.sameDate.length === 0 && counts.length === 0) return null;
  return (
    <ShowPart id="more-shows" title={SHOW_SECTION_TITLES.moreShows} card={false}>
      <div className="flex flex-col gap-2.5">
        {more.sameDate.map((other) => (
          <p key={other.slug}>
            <span className="block text-small font-semibold text-body">{MORE_SHOWS_WORDS.sameDate}</span>
            <LinkOrText href={publicHref("Show", other.slug)} text={other.date} />
            {other.place && <span className="block text-body">{other.place}</span>}
          </p>
        ))}
        {counts.length > 0 && (
          <ul role="list" className="flex flex-col">
            {counts.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={SMALL_LINK}>
                  {link.text}
                </Link>
              </li>
            ))}
          </ul>
        )}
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
 * The setlist's place on a show with no setlist (HSA-567): one sentence, said once. The header's
 * pills link to the shows next to it (HSA-570). A show that did not take place says nothing here:
 * its header says its status, and the sentence would suggest that it took place.
 */
export function NoSetlist({ show }: { show: PublicShow }) {
  if (show.statusWords) return null;
  return (
    <p className="text-setlist-phone text-body sm:text-setlist" data-no-setlist>
      {NO_SETLIST_LINE}
    </p>
  );
}
