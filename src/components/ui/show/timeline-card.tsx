import Link from "next/link";
import { Card } from "@/components/ui/card";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { VenueLine } from "@/components/ui/list/venue-line";
import { TITLE_LINK } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicShowCard } from "@/lib/data/public/card-types";
import { publicHref } from "@/lib/record-links";
import { HAS_RECORDING, NO_SETLIST_LINE, cardKindWords, dateDoubt, listDateText, placeLineText } from "@/lib/data/wording";
import { NoteList, SetLine } from "./setlist-view";

/** The small headphones mark of a show with a public recording (HSA-585): a stroke drawing in the band's ink. */
function RecordingMark() {
  return (
    <svg
      role="img"
      aria-label={HAS_RECORDING}
      data-has-recording=""
      viewBox="0 0 24 24"
      className="ml-2 inline-block size-4 align-baseline text-band-ink"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <title>{HAS_RECORDING}</title>
      <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
    </svg>
  );
}

/**
 * The header strip, a slim show page header (HSA-585): the band's tint with its bar on top; the
 * date in the serif as the link to the show, with a second show's time, the headphones mark and
 * "(not certain)"; the place; and at the right the band in its dark colour, with an unusual show
 * type or a status after it in plain words.
 */
function CardHeader({ card }: { card: PublicShowCard }) {
  const href = publicHref("Show", card.slug);
  const date = listDateText(card.date) ?? "Date not known";
  const place = placeLineText(card.placeLine, card.placeCertainty);
  const after = [card.kind ? cardKindWords(card.kind) : null, card.statusWords].filter((words): words is string => Boolean(words));
  return (
    <div data-card-header="" className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 border-t-4 border-band-bar bg-band-bg px-4 py-2.5 shadow-[inset_0_2px_0_var(--band-bar2)] sm:px-5">
      <div className="flex min-w-0 flex-col">
        <h3 className="font-display text-lead font-semibold text-ink tabular-nums">
          {href ? (
            <Link href={href} prefetch={false} className={TITLE_LINK}>
              {date}
              {card.timeText && <span className="font-sans text-small font-normal text-body">{` · ${card.timeText} show`}</span>}
              {place && <span className="sr-only">, {place}</span>}
            </Link>
          ) : (
            date
          )}
          {card.hasRecording && <RecordingMark />}
          <UncertainMark doubt={dateDoubt(card.date)} quiet />
        </h3>
        {card.placeLine.length > 0 && (
          <p className="text-small text-ink">
            {/* Quiet links, as in the show page header: gold text is under 4.5:1 on a band's tint. */}
            <VenueLine line={card.placeLine} certainty={card.placeCertainty} quietDoubt quietLinks plainLinks />
          </p>
        )}
      </div>
      {card.band && (
        <p data-card-band="" className="pt-1 text-small">
          <span className="font-bold text-band-ink">{card.band.name}</span>
          {after.length > 0 && <span className="text-body">{after.map((words) => ` · ${words}`).join("")}</span>}
          <UncertainMark doubt={card.statusWords ? card.statusDoubt : null} quiet />
        </p>
      )}
      {!card.band && after.length > 0 && <p className="pt-1 text-small text-body">{after.join(" · ")}</p>}
    </div>
  );
}

/**
 * The card's setlist (HSA-585): the show page's Complete view lines, one set to a line, then under
 * a faint rule the numbered notes and why a set's setlist is incomplete, with no number. A show
 * with no setlist says so in one grey line; a show that did not take place says nothing more.
 */
function CardSetlist({ card }: { card: PublicShowCard }) {
  if (!card.listed) return card.statusWords ? null : <p className="text-show-small text-body">{NO_SETLIST_LINE}</p>;
  const incomplete = [...new Set(card.lines.sets.flatMap((set) => (set.incomplete ? [set.incomplete] : [])))];
  return (
    <>
      <div className="flex flex-col gap-0.5">
        {card.lines.sets.map((set) => (
          <SetLine key={set.id} set={set} look="card" />
        ))}
      </div>
      {(card.lines.notes.length > 0 || incomplete.length > 0) && (
        <div data-card-notes="" className="mt-2 flex flex-col gap-0.5 border-t border-line pt-2">
          <NoteList notes={card.lines.notes} look="card" />
          {incomplete.map((line) => (
            <p key={line} className="text-show-small text-body">
              {line}
            </p>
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
 * hundreds of these, so the card stays light (HSA-590): plain links, one short class per link,
 * no preloading, and no layout or paint while it is off screen.
 */
export function TimelineCard({ card, hidden = false }: { card: PublicShowCard; hidden?: boolean }) {
  return (
    <Card as="li" flush className={`card-lazy ${bandThemeClass(card.band)}`} data-show={card.id} hidden={hidden || undefined}>
      <CardHeader card={card} />
      <div className="flex flex-col px-4 py-3 sm:px-5">
        <CardSetlist card={card} />
      </div>
    </Card>
  );
}
