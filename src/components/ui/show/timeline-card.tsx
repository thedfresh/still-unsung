import { UncertainMark } from "@/components/ui/uncertain-mark";
import { cardPlaceLine } from "@/components/ui/list/venue-line";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicShowDate, PublicTimelineCard } from "@/lib/data/public/card-types";
import { publicHref } from "@/lib/record-links";
import { NO_SETLIST_LINE, cardKindWords, dateDoubt, dateMarkWords, dateWithTime, listDateText, placeLineText } from "@/lib/data/wording";
import { NoteList, cardSetLine } from "./setlist-view";
import { RecordingMark } from "./recording-mark";

/**
 * What a show's date says in a list (the card, and the show list's row, HSA-671): the show's
 * address, the date as the list reads it, the place line for a screen reader, and the date's doubt.
 * A mark is drawn only with a doubt: most shows have none, and each mark costs the render.
 */
export function cardDateFacts(card: PublicShowDate): { href: string | null; date: string; place: string; doubt: string | null } {
  return {
    href: publicHref("Show", card.slug),
    date: dateWithTime(listDateText(card.date) ?? "Date not known", null),
    place: placeLineText(card.placeLine, card.placeCertainty),
    doubt: dateMarkWords(dateDoubt(card.date), card),
  };
}

/**
 * The header strip, a slim show page header (HSA-585): the band's tint with its bar on top; the
 * date in the serif as the link to the show, with the show's label, the "?" mark and
 * the headphones mark; the place; and at the right the band in its dark colour, with an unusual show
 * type or a status after it in plain words. The strip's class styles all of it (`card-head`): no
 * part carries a class of its own (HSA-600).
 */
function cardHeader(card: PublicTimelineCard) {
  const { href, date, place, doubt: dateDoubtWords } = cardDateFacts(card);
  const after = [card.kind ? cardKindWords(card.kind) : null, card.statusWords].filter((words): words is string => Boolean(words));
  const statusDoubt = card.statusWords && !card.tookPlace ? card.statusDoubt : null;
  return (
    <div data-card-header="" className="card-head">
      <div>
        <h3>
          {href ? (
            <a href={href}>
              {date}
              {card.timeText && <small>{` (${card.timeText})`}</small>}
              {place && <span className="sr-only">{`, ${place}`}</span>}
            </a>
          ) : (
            date
          )}
          {/* The "?" is about the date: it comes before the headphones, or it reads as a doubt about the recording. */}
          {dateDoubtWords ? <UncertainMark doubt={dateDoubtWords} /> : null}
          {card.hasRecording && <RecordingMark />}
        </h3>
        {/* Quiet links, as in the show page header: gold text is under 4.5:1 on a band's tint. */}
        {card.placeLine.length > 0 && <p>{cardPlaceLine(card.placeLine, card.placeCertainty)}</p>}
      </div>
      {card.band && (
        <p data-card-band="">
          <b>{card.band.name}</b>
          {after.length > 0 && <span>{after.map((words) => ` · ${words}`).join("")}</span>}
          {statusDoubt ? <UncertainMark doubt={statusDoubt} /> : null}
        </p>
      )}
      {!card.band && after.length > 0 && <p data-card-band="">{after.join(" · ")}</p>}
    </div>
  );
}

/**
 * The card's setlist (HSA-585): the show page's Complete view lines, one set to a line, then under
 * a faint rule the numbered notes and why a set's setlist is incomplete, with no number. A show
 * with no setlist says so in one grey line; a show that did not take place says nothing more.
 * The show list's row draws the same setlist, with its own words for no setlist (`show-line.tsx`, HSA-671).
 */
export function cardSetlist(card: PublicTimelineCard, none: string = NO_SETLIST_LINE) {
  if (!card.listed) return !card.tookPlace ? null : <p className="card-none">{none}</p>;
  const incomplete = [...new Set(card.lines.sets.flatMap((set) => (set.incomplete ? [set.incomplete] : [])))];
  return (
    <>
      {card.lines.sets.map(cardSetLine)}
      {(card.lines.notes.length > 0 || incomplete.length > 0) && (
        <div data-card-notes="" className="card-notes">
          <NoteList notes={card.lines.notes} look="card" />
          {incomplete.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
    </>
  );
}

/**
 * One show in a list of shows (HSA-385, HSA-585): a slim version of the show page's header and
 * its Complete view setlist. No first note, no bill line, no set facts, no chips. Every value
 * comes worded from the data layer and the wording module; the card counts nothing. A list draws
 * hundreds of these, so the card stays light (HSA-590, HSA-600): plain links, no preloading, no
 * layout or paint while it is off screen, and the classes on the containers only (`show-card`,
 * `card-head`, `card-body`, `card-set`, `card-notes` in `globals.css`), so no title, link or mark
 * carries one. Its header, its setlist and their parts are plain functions, not components: each
 * component costs the server's render time, hundreds of times over (HSA-622).
 */
export function TimelineCard({ card }: { card: PublicTimelineCard }) {
  return (
    <li data-show-card={card.id} className={`show-card card-lazy ${bandThemeClass(card.band)}`.trim()}>
      {cardHeader(card)}
      <div className="card-body">{cardSetlist(card)}</div>
    </li>
  );
}
