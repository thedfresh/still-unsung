import Link from "next/link";
import { island } from "@/components/ui/island";
import { FullSetlists } from "@/components/ui/list/full-setlists";
import { showCell } from "@/components/ui/list/show-cell";
import { CountHeading } from "@/components/ui/show/count-heading";
import { PlainShowLines } from "@/components/ui/show/plain-show-lines";
import { CardListKey } from "@/components/ui/show/setlist-key";
import { LINK, SMALL_LINK } from "@/components/ui/styles";
import type { Found } from "@/lib/data/search";
import type { FoundRecord, FoundTableGroup } from "@/lib/data/public/search-records";
import type { BestShows, DateShows, EventShows } from "@/lib/data/public/search-shows";
import { foundCount, seeAllOf } from "@/lib/data/wording";
import { NAME_KEY, sortValues, type InstantRow } from "@/lib/lists/instant";
import { compareNames } from "@/lib/order/names";
import { publicHref } from "@/lib/record-links";
import { songPageMarkStyle } from "@/lib/shows/link-filters";
import { showCountWords } from "@/lib/shows/show-list";
import { FoundTable } from "./found-table";

/** A group of records: an island on the plain public server, so it sorts in the page. */
const RecordTable = island("found-table", FoundTable);

/** Whether a search found nothing at all. */
export function isEmptyFound(found: Found): boolean {
  return !foundSomething(found) && !found.date;
}

/** Whether the archive has a record or a show for a search. A date with no show has its page, but it found nothing (HSA-54). */
export function foundSomething(found: Found): boolean {
  return found.groups.length > 0 || found.events.length > 0 || found.shows.length > 0;
}

/** What the search can find: the line of a search with no result. */
export const SEARCH_FINDS = "The search looks at names and dates only. Try part of a song, person, band, place or event name, or a date such as 1978-07-15.";

/** The heading of the best match's shows: "Shows in Boston", "Shows at The Hall", "Shows with Barry Melton". */
function bestHeading(best: BestShows): string {
  switch (best.kind) {
    case "place":
      return `Shows ${best.isVenue ? "at" : "in"} ${best.label}`;
    case "work":
      return `Shows with ${best.label} played`;
    default:
      return `Shows with ${best.label}`;
  }
}

/** The records of a group as rows of the plain table, with what each column sorts by. */
export function foundRows(records: readonly FoundRecord[]): InstantRow[] {
  const values = sortValues(records, { [NAME_KEY]: (one) => one.label, kind: (one) => one.kindWord, shows: (one) => one.shows, first: (one) => one.firstAt, last: (one) => one.lastAt }, compareNames);
  return records.map((one, i) => ({
    key: `${one.kind}-${one.id}`,
    names: [one.label],
    cells: { [NAME_KEY]: [{ text: one.label, href: one.href }], kind: one.kindWord, shows: one.shows, first: showCell(one.first), last: showCell(one.last) },
    values: values[i],
    phone: { unit: one.shows === 1 ? "show" : "shows", line: [{ text: one.kindWord }] },
  }));
}

/** The one link from the shows of a date to the page of that date, where the filters are; or to its year, when the date has no show that counts. */
function dateLink(date: DateShows, className: string) {
  const to = date.year ? { words: seeAllOf(date.year.year), href: date.year.href } : { words: seeAllOf(date.words), href: date.href };
  return (
    <Link href={to.href} className={className}>
      {to.words}
    </Link>
  );
}

/** A typed date: all its shows, or one line that says it has none, with a link to its year (drawing `SearchNoShow`). */
function DateResults({ date }: { date: DateShows }) {
  if (date.cards.length === 0) {
    return (
      <p className="mt-4 text-body" role="status">
        {date.on ? "No show is known on this date." : `No show is known in ${date.words}.`}
        {date.year && <> {dateLink(date, LINK)}</>}
      </p>
    );
  }
  // The list of a whole year has a heading for each month, as the year's page has.
  const wholeYear = /^\d+$/.test(date.words);
  return (
    <section aria-labelledby="results-date" className="flex flex-col">
      <CountHeading id="results-date" count={date.total > 0 ? showCountWords(date.total) : null}>
        {`Shows ${date.on ? "on" : "in"} ${date.words}`}
      </CountHeading>
      {(date.total > 0 || date.year) && <p className="mb-2">{dateLink(date, SMALL_LINK)}</p>}
      <CardListKey cards={date.cards} />
      <PlainShowLines cards={date.cards} months={wholeYear ? { counted: date.counted } : undefined} />
    </section>
  );
}

/** The events found: each name as a small bold heading, then its shows as rows (drawing `SearchMelton`). The key is here only when no list under it has one. */
function EventResults({ events, found, withKey }: { events: readonly EventShows[]; found: number; withKey: boolean }) {
  return (
    <section aria-labelledby="results-events" className="flex flex-col">
      <CountHeading id="results-events" count={foundCount(events.length, found)}>
        Events
      </CountHeading>
      {withKey && <CardListKey cards={events.flatMap((event) => event.cards)} />}
      {events.map((event) => (
        <div key={event.id} className="mt-2 flex flex-col">
          <h3 className="font-semibold text-ink">{event.label}</h3>
          <PlainShowLines cards={event.cards} />
        </div>
      ))}
    </section>
  );
}

/** What the page draws: the records found, the events, the best match's shows, and the shows of a date. */
export interface SearchResultsProps {
  text: string;
  found: Found;
  groups: readonly FoundTableGroup[];
  events: readonly EventShows[];
  best: BestShows | null;
  date: DateShows | null;
}

/**
 * The results of a search (HSA-678): the records found first, as plain tables with their totals,
 * then the events with their shows, then the shows of the best match with their setlists under
 * the one filter row of the page. A date gives its shows, or one line when it has none.
 */
export function SearchResults({ text, found, groups, events, best, date }: SearchResultsProps) {
  if (isEmptyFound(found)) {
    return (
      <p className="mt-4 text-body" role="status">
        Nothing found for “{text}”. {SEARCH_FINDS}
      </p>
    );
  }
  if (date) return <DateResults date={date} />;
  return (
    <div className="flex flex-col">
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`results-${group.key}`} className="flex flex-col">
          <CountHeading id={`results-${group.key}`} count={foundCount(group.records.length, group.found)}>
            {group.heading}
          </CountHeading>
          <RecordTable caption={group.heading} rows={foundRows(group.records)} />
        </section>
      ))}
      {events.length > 0 && <EventResults events={events} found={found.eventsFound} withKey={!best} />}
      {best && (
        <section aria-labelledby="results-best" className="flex flex-col">
          <CountHeading id="results-best" count={showCountWords(best.total)}>
            {bestHeading(best)}
          </CountHeading>
          <FullSetlists shows={best.shows} filters={best.filters} ofOneBand={best.kind === "band"} countNote={best.countNote} mark={best.kind === "work" ? songPageMarkStyle(publicHref("Work", best.record.slug) ?? "") : null} />
        </section>
      )}
    </div>
  );
}
