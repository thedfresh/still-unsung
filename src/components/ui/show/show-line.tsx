import type { ReactNode } from "react";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { cardPlaceLine } from "@/components/ui/list/venue-line";
import { bandStripeClass } from "@/lib/band-theme";
import type { PublicShowDate, PublicTimelineCard } from "@/lib/data/public/card-types";
import { rollLayout } from "@/lib/shows/roll-up";
import { NO_PLACE_WORDS, ROW_NO_SETLIST, cardKindWords, rollEndText, rolledNoSetlistWords } from "@/lib/data/wording";
import { RecordingMark } from "./recording-mark";
import { cardDateFacts, cardSetlist } from "./timeline-card";

/**
 * One row of the show list (HSA-671; plan log, 2026-12-30, "One design: the row of a show with its
 * setlist, and the roll-up"): the date, the band and the place on the left, the setlist on the
 * right, the band's colour on the left edge. Shows that nothing but the date tells apart share a
 * row (`rollUp`). The list draws hundreds of rows, so every part is a plain function, not a
 * component, and only the containers carry a class (`show-line`, `line-head`, `line-body`,
 * `line-dates` in `globals.css`; HSA-600, HSA-622).
 */

/** The date as the list reads it ("1978-05-12"), with the show's label ("Midnight") when it has one. */
function dateText(card: PublicTimelineCard): string {
  const { date } = cardDateFacts(card);
  return card.timeText ? `${date} (${card.timeText})` : date;
}

/** A range of dates ("1963-05-17 to 1963-05-19") in two parts, so it can wrap after "to" and never inside a date. */
function rangeParts(date: string): ReactNode {
  const [from, to] = date.split(" to ");
  if (!to) return date;
  return (
    <>
      <span data-day="">{from} to</span> <span data-day="">{to}</span>
    </>
  );
}

/**
 * A show's date as the link to the show, with its label in `small` (`label`: " (Early)" in a row,
 * " Early" in the list of dates) and, for a screen reader, the place: each date is heard with its
 * place. Then the "?" of a doubtful date. The show list's rows and the list of dates draw it.
 */
export function dateLink(card: PublicShowDate, label: string | null): ReactNode {
  const { href, date, place, doubt } = cardDateFacts(card);
  const words = (
    <>
      {rangeParts(date)}
      {label && <small>{label}</small>}
      {place && <span className="sr-only">{`, ${place}`}</span>}
    </>
  );
  return (
    <>
      {href ? <a href={href}>{words}</a> : words}
      {doubt ? <UncertainMark doubt={doubt} /> : null}
    </>
  );
}

/**
 * A show's date line: the date as the link to the show, with its label; the "?" of a doubtful
 * date, then the headphones mark. In a row of several shows the line carries the show's `id`, so
 * a filter hides it alone (`hiddenCardsStyle`).
 */
function dateLine(card: PublicTimelineCard, id: number | undefined): ReactNode {
  return (
    <h3 key={card.id} data-show-card={id}>
      {/* The "?" is about the date: it comes before the headphones, or it reads as a doubt about the recording. */}
      {dateLink(card, card.timeText && ` (${card.timeText})`)}
      {card.hasRecording && <RecordingMark />}
    </h3>
  );
}

/** An unusual kind of show ("Studio session"), then its status, in plain words: what every list of shows says after the band. */
export function kindAndStatus(card: PublicShowDate): string[] {
  return [card.kind ? cardKindWords(card.kind) : null, card.statusWords].filter((words): words is string => Boolean(words));
}

/** The "?" of a doubtful status, after its words. The doubt of a show that took place goes after its date (`dateLink`). */
export function statusMark(card: PublicShowDate): ReactNode {
  return card.statusWords && !card.tookPlace && card.statusDoubt ? <UncertainMark doubt={card.statusDoubt} /> : null;
}

/**
 * The band in its dark colour, with an unusual kind of show or a status after it in plain words. A
 * rolled-up row draws it once. A band's own page leaves the band out (`withBand` false): the kind
 * and the status stay.
 */
function bandLine(card: PublicTimelineCard, withBand: boolean): ReactNode {
  const after = kindAndStatus(card);
  const band = withBand ? card.band : null;
  if (!band && after.length === 0) return null;
  return (
    <p data-card-band="">
      {band ? <b>{band.name}</b> : null}
      {after.length > 0 && <span>{(band ? after.map((words) => ` · ${words}`) : [after.join(" · ")]).join("")}</span>}
      {statusMark(card)}
    </p>
  );
}

/** The place line, one link to the show's place (plan log, 2026-12-23), or "Place not known". */
function placeLine(card: PublicTimelineCard): ReactNode {
  return <p data-place="">{card.placeLine.length > 0 ? cardPlaceLine(card.placeLine, card.placeCertainty) : NO_PLACE_WORDS}</p>;
}

/**
 * One choice of words for each show of a rolled-up row (`data-from`, `data-to`, `data-count`):
 * the page shows one, the whole row's by default, and the filter's style picks another
 * (`rollUpStyle`) when it hides some of the row's shows.
 */
function choices(attribute: "data-from" | "data-to" | "data-count", words: readonly ReactNode[]): ReactNode {
  return (
    <span {...{ [attribute]: "" }}>
      {words.map((one, i) => (
        <span key={i}>{one}</span>
      ))}
    </span>
  );
}

/** A date of the range heading, with the "?" of a doubtful date (plan log, 2026-12-23: the "?" stays in every view of the date). */
function rangeDate(text: string, card: PublicTimelineCard): ReactNode {
  const { doubt } = cardDateFacts(card);
  return (
    <>
      {text}
      {doubt ? <UncertainMark doubt={doubt} /> : null}
    </>
  );
}

/**
 * The first and last date of a row of four or more shows ("1976-04-02 to 04-17"), as the row's
 * heading. It may wrap before "to": a label makes it long ("1978-07-07 (Early) to 07-08 (Late)").
 */
function rangeHeading(cards: readonly PublicTimelineCard[]): ReactNode {
  const dates = cards.map(dateText);
  return (
    <h3 data-range="">
      {choices(
        "data-from",
        cards.map((card, i) => rangeDate(dates[i], card)),
      )}
      {/* The space before "to" is the one place the heading wraps. */}{" "}
      <span data-upto="">
        {"to "}
        {choices(
          "data-to",
          cards.map((card, i) => rangeDate(rollEndText(dates[0], dates[i]), card)),
        )}
      </span>
    </h3>
  );
}

/** Every date of a row of four or more shows, in columns, each the link to its show. */
function dateColumns(cards: readonly PublicTimelineCard[], filtered: boolean): ReactNode {
  return (
    <ul role="list" className="line-dates">
      {cards.map((card) => {
        const { href, place, doubt } = cardDateFacts(card);
        const words = (
          <>
            {dateText(card)}
            {place && <span className="sr-only">{`, ${place}`}</span>}
          </>
        );
        return (
          <li key={card.id} data-show-card={filtered ? card.id : undefined}>
            {href ? <a href={href}>{words}</a> : words}
            {doubt ? <UncertainMark doubt={doubt} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** A row of one show: its header on the left, its setlist on the right. */
function oneShowRow(card: PublicTimelineCard, withBand: boolean, filtered: boolean): ReactNode {
  return (
    <li key={card.id} data-show-card={filtered ? card.id : undefined} className={`show-line card-lazy ${bandStripeClass(card.band)}`}>
      <div data-card-header="" className="line-head">
        {dateLine(card, undefined)}
        {bandLine(card, withBand)}
        {placeLine(card)}
      </div>
      <div className="line-body">{cardSetlist(card, ROW_NO_SETLIST)}</div>
    </li>
  );
}

/**
 * A row of several shows (`rollUp`): two or three give each date its own line; four or more give
 * the first and last date on the left and every date in columns on the right. The count on the
 * right follows the shows a filter leaves (`rollUpStyle`).
 */
function rolledRow(cards: readonly PublicTimelineCard[], withBand: boolean, filtered: boolean): ReactNode {
  const first = cards[0];
  const columns = rollLayout(cards.length) === "columns";
  const counts = cards.map((_, i) => rolledNoSetlistWords(i + 1));
  return (
    <li key={first.id} data-roll={filtered ? first.id : undefined} className={`show-line card-lazy ${bandStripeClass(first.band)}`}>
      <div data-card-header="" className="line-head" data-lines={columns ? undefined : ""}>
        {columns ? rangeHeading(cards) : cards.map((card) => dateLine(card, filtered ? card.id : undefined))}
        {bandLine(first, withBand)}
        {placeLine(first)}
      </div>
      <div className="line-body">
        <p className="card-none">{choices("data-count", counts)}</p>
        {columns && dateColumns(cards, filtered)}
      </div>
    </li>
  );
}

/**
 * One row of the list: one show, or several that share a row. A filter row hides rows by the IDs
 * they carry (`hiddenCardsStyle`), wherever they are on the page: a list with no filter row of its
 * own carries none (`filtered` false).
 */
export function showLine(row: readonly PublicTimelineCard[], withBand = true, filtered = true): ReactNode {
  return row.length === 1 ? oneShowRow(row[0], withBand, filtered) : rolledRow(row, withBand, filtered);
}
