import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { PublicShowCard } from "@/lib/data/public/show-list-types";
import { publicHref } from "@/lib/record-links";
import type { CompactSet } from "@/lib/data/setlist/compact";
import { monthPeriod, periodPath, yearPeriod } from "@/lib/shows/period";
import { countWords, dateWords, placeLineText, publicDate } from "@/lib/data/wording";
import { LINK, SMALL_LINK } from "@/components/ui/styles";
import { VenueLine } from "@/components/ui/list/venue-line";

/** A record's name as a link to its page, or plain text when it has none. */
function Named({ name, href }: { name: string; href: string | null }) {
  return href ? (
    <Link href={href} className={SMALL_LINK}>
      {name}
    </Link>
  ) : (
    <>{name}</>
  );
}

/** One set as one running line: a comma between songs, "›" where a song runs into the next. */
function SetLine({ set, label }: { set: CompactSet; label: string | null }) {
  return (
    <p className="text-body">
      {label && <span className="font-semibold text-ink">{label}: </span>}
      {set.songs.map((song, i) => (
        <Fragment key={song.id}>
          <Named name={song.title} href={song.href} />
          {song.joinsNext ? (
            <span className="px-1 text-body">
              <span aria-hidden="true">›</span>
              <span className="sr-only">runs into</span>
            </span>
          ) : i < set.songs.length - 1 ? (
            ", "
          ) : null}
        </Fragment>
      ))}
    </p>
  );
}

/** The show card (A2.1, A2.7): the date, the place, the band and the compact setlist. `children` go at its foot. */
export function ShowCard({ card, headingLevel = 3, children }: { card: PublicShowCard; headingLevel?: 2 | 3; children?: ReactNode }) {
  const date = publicDate(card.date);
  const href = publicHref("Show", card.slug);
  const label = date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const place = placeLineText(card.placeLine, card.placeCertainty);
  const sets = card.setlist.sets;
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
      </Heading>
      <p className="flex flex-wrap gap-x-3 text-small text-body">
        <VenueLine line={card.placeLine} certainty={card.placeCertainty} />
        {card.band && <Named name={card.band.name} href={publicHref("Band", card.band.slug)} />}
        {card.billedAs && <span className="italic">billed as {card.billedAs}</span>}
        {card.statusWords && <span className="font-semibold text-ink">{card.statusWords}</span>}
      </p>
      {sets.length === 0 ? (
        <p className="text-small italic text-body">The archive holds no setlist for this show yet.</p>
      ) : (
        sets.map((set) => <SetLine key={set.id} set={set} label={sets.length > 1 || set.band ? `${set.label}${set.band ? ` (${set.band})` : ""}` : null} />)
      )}
      {fragments && <p className="text-small text-body">Also {fragments}.</p>}
      {children}
    </li>
  );
}

/** Cards under a heading for each year, or each month. The heading links to that period's page. */
export function ShowCards({ cards, groupBy }: { cards: PublicShowCard[]; groupBy: "year" | "month" }) {
  const groups: { key: string; title: string; href: string | null; cards: PublicShowCard[] }[] = [];
  for (const card of cards) {
    const { dateYear: year, dateMonth: month } = card.date;
    const key = groupBy === "year" ? String(year) : `${year}-${month}`;
    let group = groups.at(-1);
    if (!group || group.key !== key) {
      const title = groupBy === "year" ? (year === null ? "Year not known" : String(year)) : (dateWords(year, month, null) ?? "Date not known");
      const href = year === null ? null : periodPath(groupBy === "month" && month !== null ? monthPeriod(year, month) : yearPeriod(year));
      // A year-only show sits in a group of its own on a year page: "1978", month not known.
      group = { key, title: groupBy === "month" && month === null && year !== null ? `${year}, month not known` : title, href, cards: [] };
      groups.push(group);
    }
    group.cards.push(card);
  }
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`shows-${group.key}`}>
          <h2 id={`shows-${group.key}`} className="border-b-2 border-band-border pb-1 text-section font-semibold text-band-ink">
            {group.href ? (
              <Link href={group.href} className={LINK}>
                {group.title}
                <span className="sr-only">, open the page of this period</span>
              </Link>
            ) : (
              group.title
            )}
          </h2>
          <ol role="list">
            {group.cards.map((card) => (
              <ShowCard key={card.id} card={card} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
