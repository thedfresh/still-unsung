import { Fragment, type ReactNode } from "react";
import { cardPlaceLine } from "@/components/ui/list/venue-line";
import { RecordingMark } from "@/components/ui/show/recording-mark";
import { dateLink } from "@/components/ui/show/show-line";
import { bandStripeClass } from "@/lib/band-theme";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { DATE_LIST_KEY, HAS_SETLIST, NO_PLACE_WORDS, cardKindWords, yearSpanText } from "@/lib/data/wording";
import { dateEntries, dateYears, type DateYears } from "@/lib/shows/date-entries";
import { showCountWords } from "@/lib/shows/show-list";

/**
 * The list of dates (HSA-675; plan log, 2026-12-30, "One design: the list of dates on band and
 * place pages"): a band, place or song page's shows by year, in order, two columns on a wide screen
 * and one on a phone. An entry is the dates, one under another, with the venue beside them
 * (`dateEntries`); the band's colour is on the entry's left edge. The marks for a setlist and a
 * recording are left of the date. The date column has one fixed width (`date-entry` in
 * `globals.css`), so every venue starts at the same point. Every part is a plain function, and only
 * the containers carry a class (HSA-600, HSA-622).
 */

/** The setlist mark: three lines, one CSS mask (`set-mark`), as the headphones are. */
function setlistMark(): ReactNode {
  return <span role="img" aria-label={HAS_SETLIST} title={HAS_SETLIST} className="set-mark" />;
}

/** The two marks of a show, in a box of one width, so every date starts at the same point. */
function marks(card: PublicTimelineCard): ReactNode {
  return (
    <span data-marks="">
      {card.listed && setlistMark()}
      {card.hasRecording && <RecordingMark />}
    </span>
  );
}

/**
 * One date of an entry: the marks, then the date as the link to the show, with its label
 * ("Midnight") and, for a screen reader, the venue: each date is heard with its place.
 */
function dateLine(card: PublicTimelineCard): ReactNode {
  return (
    <p key={card.id}>
      {marks(card)}
      {dateLink(card, card.timeText && ` ${card.timeText}`)}
    </p>
  );
}

/** The venue of an entry, with an unusual kind of show or a status after it; the band too on a page that is not the band's. */
function placeOf(card: PublicTimelineCard, withBand: boolean): ReactNode {
  const after = [card.kind ? cardKindWords(card.kind) : null, card.statusWords, withBand ? (card.band?.name ?? null) : null].filter((words): words is string => Boolean(words));
  return (
    <p data-place="">
      {card.placeLine.length > 0 ? cardPlaceLine(card.placeLine, card.placeCertainty) : NO_PLACE_WORDS}
      {after.map((words) => (
        // The space lets the words wrap to a line of their own on a phone.
        <Fragment key={words}>
          {" "}
          <b>{words}</b>
        </Fragment>
      ))}
    </p>
  );
}

/** One entry: its dates on the left, the venue on the right, the band's colour on the left edge. */
function entry(cards: readonly PublicTimelineCard[], withBand: boolean): ReactNode {
  const first = cards[0];
  return (
    <li key={first.id} className={`date-entry ${bandStripeClass(first.band)}`}>
      <div data-dates="">{cards.map(dateLine)}</div>
      {placeOf(first, withBand)}
    </li>
  );
}

/** A heading's words: its year, its run of years ("1962–1975"), or "Date not known". */
function yearsTitle(group: DateYears<PublicTimelineCard>): string {
  return yearSpanText(group.first, group.last) ?? "Date not known";
}

/** The key above the list: what the two marks mean. None when no show has either. */
function listKey(cards: readonly PublicTimelineCard[]): ReactNode {
  const setlist = cards.some((card) => card.listed);
  const recording = cards.some((card) => card.hasRecording);
  if (!setlist && !recording) return null;
  return (
    <p className="date-key">
      <span className="sr-only">Key: </span>
      {setlist && (
        <span>
          {setlistMark()} {DATE_LIST_KEY.setlist}
        </span>
      )}
      {recording && (
        <span>
          <RecordingMark /> {DATE_LIST_KEY.recording}
        </span>
      )}
    </p>
  );
}

/**
 * The list of dates of `cards`, in their order, under year headings (`dateYears`), each with its
 * count. `withBand` adds the band after the venue, for a page of shows by several bands; a band's
 * own page leaves it out. `id` prefixes the headings' IDs.
 */
export function DateList({ cards, withBand = false, id = "dates" }: { cards: readonly PublicTimelineCard[]; withBand?: boolean; id?: string }) {
  return (
    <div className="flex w-full flex-col">
      {listKey(cards)}
      {dateYears(cards).map((group) => (
        <section key={group.key} aria-labelledby={`${id}-${group.key}`}>
          <div className="line-group">
            <h2 id={`${id}-${group.key}`}>{yearsTitle(group)}</h2>
            <span>{showCountWords(group.shows.length)}</span>
          </div>
          <ul role="list" className="date-entries">
            {dateEntries(group.shows).map((cards) => entry(cards, withBand))}
          </ul>
        </section>
      ))}
    </div>
  );
}
