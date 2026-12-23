import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { PublicShowCard } from "@/lib/data/public/card-types";
import { publicHref } from "@/lib/record-links";
import type { CompactSet } from "@/lib/data/setlist/compact";
import { NO_SETLIST, countWords, placeLineText, dateMarkWords, publicDateMark, dateWithTime } from "@/lib/data/wording";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { cardGroups } from "./card-groups";
import { CardSections } from "./card-sections";
import { TimelineCard } from "./timeline-card";
import { LINK, SMALL_LINK } from "@/components/ui/styles";
import { VenueLine } from "@/components/ui/list/venue-line";

/** A record's name as a link to its page, or plain text when it has none. */
function Named({ name, href, doubt }: { name: string; href: string | null; doubt?: string }) {
  return href ? (
    <Link href={href} className={SMALL_LINK}>
      {name}
      <UncertainMark doubt={doubt} />
    </Link>
  ) : (
    <>
      {name}
      <UncertainMark doubt={doubt} />
    </>
  );
}

/** One set as one running line: a comma between songs, "›" where a song runs into the next. */
function SetLine({ set, label }: { set: CompactSet; label: string | null }) {
  return (
    <p className="text-body">
      {label && <span className="font-semibold text-ink">{label}: </span>}
      {set.songs.map((song, i) => (
        <Fragment key={song.id}>
          <Named name={song.title} href={song.href} doubt={song.doubt} />
          {song.joinsNext ? (
            <span className="text-body">
              {" "}
              <span aria-hidden="true">›</span>
              <span className="sr-only"> runs into </span>{" "}
            </span>
          ) : i < set.songs.length - 1 ? (
            ", "
          ) : null}
        </Fragment>
      ))}
    </p>
  );
}

/** The label before a set's line: its name when there are several sets, and its band. Null for a plain set of one band. */
function setLineLabel(set: CompactSet, several: boolean): string | null {
  const name = several ? set.label : "";
  const text = set.band ? `${name}${name ? " " : ""}(${set.band})` : name;
  return text || null;
}

/** The note under the songs of a show that does not count. */
const NOT_COUNTED_SONGS = "Not counted: these songs add nothing to the song counts.";

/** A card's compact setlist, one line per set; a set's name shows when there are several, or a band of its own. */
export function SetLines({ card }: { card: PublicShowCard }) {
  const sets = card.setlist.sets;
  if (sets.length === 0) return <p className="text-small italic text-body">{NO_SETLIST}</p>;
  const lines = sets.map((set) => <SetLine key={set.id} set={set} label={setLineLabel(set, sets.length > 1)} />);
  if (card.counted) return lines;
  // A show whose type does not count lists its songs, and says they add to no count (item 189).
  return (
    <>
      {lines}
      <p className="text-small italic text-body">{NOT_COUNTED_SONGS}</p>
    </>
  );
}

/** The show card (A2.1, A2.7): the date, the place, the band and the compact setlist. `children` go at its foot. */
export function ShowCard({ card, headingLevel = 3, children }: { card: PublicShowCard; headingLevel?: 2 | 3; children?: ReactNode }) {
  const date = publicDateMark(card.date);
  const href = publicHref("Show", card.slug);
  const text = dateWithTime(date.text, null);
  const label = date.iso ? <time dateTime={date.iso}>{text}</time> : text;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const place = placeLineText(card.placeLine, card.placeCertainty);
  const fragments = countWords({ songs: 0, fragments: card.setlist.fragments });
  return (
    <li className="flex flex-col gap-1 border-b border-line py-3">
      <Heading className="text-lead font-semibold text-ink">
        {href ? (
          <Link href={href} className={LINK}>
            {label}
            {card.timeText && ` (${card.timeText})`}
            {place && <span className="sr-only">, {place}</span>}
          </Link>
        ) : (
          label
        )}
        <UncertainMark doubt={dateMarkWords(date.doubt, card)} />
      </Heading>
      <p className="flex flex-wrap gap-x-3 text-small text-body">
        <VenueLine line={card.placeLine} certainty={card.placeCertainty} />
        {card.band && <Named name={card.band.name} href={publicHref("Band", card.band.slug)} />}
        {card.billedAs && <span className="italic">billed as {card.billedAs}</span>}
        {card.kind && <span className="font-semibold text-ink">{card.kind}</span>}
        {card.statusWords && (
          <span className="font-semibold text-ink">
            {card.statusWords}
            <UncertainMark doubt={card.statusDoubt} />
          </span>
        )}
      </p>
      <SetLines card={card} />
      {fragments && <p className="text-small text-body">Also {fragments}.</p>}
      {children}
    </li>
  );
}

/**
 * Cards under a heading for each year, or each month: the filtered show list. The heading links to
 * that period's page. Each show is the list's card (`TimelineCard`, HSA-585), as on the shows index.
 */
export function ShowCards({ cards, groupBy }: { cards: PublicShowCard[]; groupBy: "year" | "month" }) {
  return (
    <div className="flex flex-col gap-4">
      <CardSections
        groups={cardGroups(cards, groupBy)}
        headingClass="border-b-2 border-band-border pb-1 text-section font-semibold text-band-ink"
        linkClass={LINK}
        linkNote="open the page of this period"
        listClass="mt-3 flex flex-col gap-3"
        card={(card) => <TimelineCard key={card.id} card={card} />}
      />
    </div>
  );
}
