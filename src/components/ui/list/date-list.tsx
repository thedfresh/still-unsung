import type { ReactNode } from "react";
import { cardPlaceLine } from "@/components/ui/list/venue-line";
import { RecordingMark } from "@/components/ui/show/recording-mark";
import { dateLink, kindAndStatus, statusMark } from "@/components/ui/show/show-line";
import { bandStripeClass } from "@/lib/band-theme";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { DATE_LIST_KEY, GAP_NOTE, HAS_SETLIST, NO_BAND_WORDS, NO_PLACE_WORDS, placeDoubt, yearSpanText } from "@/lib/data/wording";
import { dateEntries, dateYears, type DateYears } from "@/lib/shows/date-entries";
import { showCountWords } from "@/lib/shows/show-list";
import type { CardSection } from "@/lib/shows/show-filters";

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

/** The marks of a show, in a box of one width, so every date starts at the same point. Every show of a song has a setlist, so its list (`ofSong`) leaves that mark out. */
function marks(card: PublicTimelineCard, ofSong = false): ReactNode {
  return (
    <span data-marks="">
      {card.listed && !ofSong && setlistMark()}
      {card.hasRecording && <RecordingMark />}
    </span>
  );
}

/**
 * One date of an entry: the marks, then the date as the link to the show, with its label
 * ("Midnight") and, for a screen reader, the venue: each date is heard with its place. On a song
 * page (`note`) the date's gap is in its line, drawn at the entry's right edge (`gap-entries`), so
 * the two stay level when a date wraps, and a filter hides them together.
 */
function dateLine(card: PublicTimelineCard, note: DateNote | undefined): ReactNode {
  const { gap = null, words = null } = note?.(card) ?? {};
  return (
    <p key={card.id} data-show-card={card.id}>
      {marks(card, note !== undefined)}
      {dateLink(card, card.timeText && ` ${card.timeText}`)}
      {words && <small data-kind="">{words}</small>}
      {gap !== null && (
        <span data-gap="">
          <span className="sr-only">{`${DATE_LIST_KEY.gap} `}</span>
          {gap}
        </span>
      )}
    </p>
  );
}

/**
 * What a song page adds to each date (HSA-677): `gap`, the number at the right (the gap since the
 * last time), and `words`, the kind of a row that does not count ("fragment"), after the date.
 */
export type DateNote = (card: PublicTimelineCard) => { gap: string | null; words: string | null };

/** The venue of an entry, then "Band · Studio session": the band on a page that is not the band's, an unusual kind of show and a status (`kindAndStatus`). */
function placeOf(card: PublicTimelineCard, withBand: boolean): ReactNode {
  const band = withBand ? card.band?.name : null;
  const after = [...(band ? [band] : []), ...kindAndStatus(card)].join(" · ");
  return (
    <p data-place="">
      {card.placeLine.length > 0 ? cardPlaceLine(card.placeLine, card.placeCertainty) : NO_PLACE_WORDS}
      {/* The space lets the words wrap to a line of their own on a phone. */}
      {after && " "}
      {after && <b>{after}</b>}
      {statusMark(card)}
    </p>
  );
}

/**
 * One entry: its dates on the left, the venue on the right, the band's colour on the left edge. A
 * filter hides a date by its show (`data-show-card`), and the entry when it hides every date of it
 * (`data-roll`, `dateSections`).
 */
function entry(cards: readonly PublicTimelineCard[], withBand: boolean, note: DateNote | undefined): ReactNode {
  const first = cards[0];
  return (
    <li key={first.id} data-roll={first.id} className={`date-entry ${bandStripeClass(first.band)}`}>
      <div data-dates="">{cards.map((card) => dateLine(card, note))}</div>
      {placeOf(first, withBand)}
    </li>
  );
}

/**
 * The small "Gap" heading over the right edge of each column of the list that has shows: one on a
 * phone, two on a wide screen. A year with one entry fills one column, so it has one heading; a
 * filter that leaves one entry hides the second (`columnHeads`, `hiddenCardsStyle`).
 */
function gapHeadings(entries: number): ReactNode {
  return (
    <div className="gap-heads" aria-hidden="true">
      <span>{DATE_LIST_KEY.gap}</span>
      {entries > 1 && <span>{DATE_LIST_KEY.gap}</span>}
    </div>
  );
}

/** A heading's words: its year, its run of years ("1962–1975"), or "Date not known". */
function yearsTitle(group: DateYears<PublicTimelineCard>): string {
  return yearSpanText(group.first, group.last) ?? "Date not known";
}

/** True when a song's list has a gap to show: a song only heard, or played once, has none, so its list says nothing of gaps. */
function hasGaps(cards: readonly PublicTimelineCard[], note: DateNote | undefined): boolean {
  return note !== undefined && cards.some((card) => note(card).gap !== null);
}

/** The key above the list: what the marks mean and, for a song (`note`), what a gap is, at the right. None with nothing to explain. */
function listKey(cards: readonly PublicTimelineCard[], note: DateNote | undefined): ReactNode {
  const setlist = !note && cards.some((card) => card.listed);
  const recording = cards.some((card) => card.hasRecording);
  const gap = hasGaps(cards, note);
  if (!setlist && !recording && !gap) return null;
  return (
    <p className="date-key" data-setlist-key="list">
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
      {gap && <span data-gap-note="">{GAP_NOTE}</span>}
    </p>
  );
}

/** A year heading of the list, with its count of shows; a filter's style swaps the count for the count left (`data-count-of`). */
function yearsHeading(group: DateYears<PublicTimelineCard>, id: string): ReactNode {
  return (
    <div className="line-group">
      <h2 id={`${id}-${group.key}`}>{yearsTitle(group)}</h2>
      <span data-count-of={group.key}>
        <span>{showCountWords(group.shows.length)}</span>
      </span>
    </div>
  );
}

/**
 * The sections of the list of dates for the pill row's style (`hiddenCardsStyle`, HSA-676): each
 * year heading with its shows, and each entry as a roll of its shows, so a filter hides an entry
 * when it hides every date of it, and a year when it hides every show of it. `ofSong`: each year
 * has the "Gap" headings.
 */
export function dateSections(cards: readonly PublicTimelineCard[], ofSong = false): CardSection[] {
  return dateYears(cards).map((group) => ({
    key: group.key,
    ids: group.shows.map((card) => card.id),
    rolls: dateEntries(group.shows).map((one) => one.map((card) => card.id)),
    ...(ofSong && { columnHeads: true }),
  }));
}

/** The shows of one year group by band, each band once, in the order of its first show there. */
function byBand<T extends PublicTimelineCard>(shows: readonly T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const show of shows) {
    const key = show.band ? `band ${show.band.slug ?? show.band.name}` : "none";
    groups.set(key, [...(groups.get(key) ?? []), show]);
  }
  return [...groups.values()];
}

/**
 * The key, then each year heading of `cards` (`dateYears`) with its shows under it, drawn by
 * `children`. A year is a section the pill row can hide (`data-card-group`, `dateSections`).
 */
function YearSections({ cards, id, note, children }: { cards: readonly PublicTimelineCard[]; id: string; note?: DateNote; children: (shows: readonly PublicTimelineCard[]) => ReactNode }) {
  return (
    <div className="flex w-full flex-col">
      {listKey(cards, note)}
      {dateYears(cards).map((group) => (
        <section key={group.key} aria-labelledby={`${id}-${group.key}`} data-card-group={group.key}>
          {yearsHeading(group, id)}
          {children(group.shows)}
        </section>
      ))}
    </div>
  );
}

/**
 * The list of dates of one venue (HSA-676; drawings `ShadyGrove`, `ShadyGrovePhone`): under each
 * year heading, one row a band, the band at the left (above its dates on a phone) and its dates
 * across, five to a line on a wide screen and two on a phone. The marks follow the date, then the
 * small words: `aside` (the other name of the venue, "as The Door"), a doubtful place, an unusual
 * kind of show and a status, as the other lists say them (`kindAndStatus`).
 */
export function VenueDateList<T extends PublicTimelineCard>({ cards, aside, id = "dates" }: { cards: readonly T[]; aside: (card: T) => string | null; id?: string }) {
  return (
    <YearSections cards={cards} id={id}>
      {(group) => (
        <ul role="list">
          {byBand(group as T[]).map((shows) => (
            <li key={shows[0].id} className={`band-dates ${bandStripeClass(shows[0].band)}`}>
              <p>{shows[0].band?.name ?? NO_BAND_WORDS}</p>
              <ul role="list">
                {shows.map((card) => {
                  const words = [aside(card), placeDoubt(card.placeCertainty), ...kindAndStatus(card)].filter(Boolean).join(" · ");
                  return (
                    <li key={card.id}>
                      {dateLink(card, card.timeText && ` ${card.timeText}`)}
                      {marks(card)}
                      {words && <small>{` ${words}`}</small>}
                      {statusMark(card)}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </YearSections>
  );
}

/**
 * The list of dates of `cards`, in their order, under year headings (`dateYears`), each with its
 * count. `withBand` adds the band after the venue, for a page of shows by several bands; a band's
 * own page leaves it out. `note` is a song page's: the gap and the kind of each date. `id`
 * prefixes the headings' IDs.
 */
export function DateList({ cards, withBand = false, id = "dates", note }: { cards: readonly PublicTimelineCard[]; withBand?: boolean; id?: string; note?: DateNote }) {
  const gaps = hasGaps(cards, note);
  return (
    <YearSections cards={cards} id={id} note={note}>
      {(shows) => {
        const entries = dateEntries(shows);
        return (
          <>
            {gaps && gapHeadings(entries.length)}
            <ul role="list" className={gaps ? "date-entries gap-entries" : "date-entries"}>
              {entries.map((one) => entry(one, withBand, note))}
            </ul>
          </>
        );
      }}
    </YearSections>
  );
}
