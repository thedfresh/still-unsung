import { packFlags } from "@/lib/shows/show-filters";
import Link from "next/link";
import type { Found } from "@/lib/data/search";
import { island } from "@/components/ui/island";
import { FullSetlists } from "@/components/ui/list/full-setlists";
import { SectionHeading } from "@/components/ui/section-heading";
import { FoundShows } from "@/components/ui/show/found-shows";
import { ShowRows } from "@/components/ui/show/show-rows";
import { LINK, LIST_LINK } from "@/components/ui/styles";
import type { BestShows, FoundRecord } from "@/lib/data/public/search-shows";
import { countNote } from "@/lib/data/wording/record-groups";
import { songPageMarkStyle } from "@/lib/shows/link-filters";

/** The found shows and their pill row: an island on the plain public server (HSA-613), so the pills filter the rows in place. */
const ShowsFound = island("found-shows", FoundShows);

/** Whether a search found nothing at all. */
export function isEmptyFound(found: Found): boolean {
  return found.groups.length === 0 && found.events.length === 0 && found.shows.length === 0 && !found.date;
}

/** Whether the archive has a record or a show for a search. A date with no show has its page, but it found nothing (HSA-54). */
export function foundSomething(found: Found): boolean {
  return found.groups.length > 0 || found.events.length > 0 || found.shows.length > 0;
}

/** What the search can find: the line of a search with no result. */
export const SEARCH_FINDS = "The search looks at names and dates only. Try part of a song, person, band, place or event name, or a date such as 1978-07-15.";

/** The groups of records on the page, in order (drawings `SearchBoston`, `SearchMelton`). */
const RECORD_GROUPS = [
  { key: "places", heading: "Places", kinds: ["place"] },
  { key: "people", heading: "People and bands", kinds: ["person", "band"] },
  { key: "songs", heading: "Songs", kinds: ["work"] },
] as const;

/** The heading of the best match's shows: "Shows in Boston", "Shows with Barry Melton". */
function bestHeading(best: BestShows): string {
  switch (best.kind) {
    case "place":
      return `Shows in ${best.label}`;
    case "work":
      return `Shows with ${best.label} played`;
    default:
      return `Shows with ${best.label}`;
  }
}

/** A heading with its count beside it, in the small sans. */
function CountedHeading({ id, children, count }: { id: string; children: string; count: string }) {
  return (
    <SectionHeading id={id}>
      {children} <span className="font-sans text-small font-normal whitespace-nowrap text-body">{count}</span>
    </SectionHeading>
  );
}

/** One group of records: a plain list with the shows, the first and the last show of each. */
function RecordTable({ id, heading, records }: { id: string; heading: string; records: readonly FoundRecord[] }) {
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <CountedHeading id={id} count={`${records.length} found`}>
        {heading}
      </CountedHeading>
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-rule text-small text-body">
              <th scope="col" className="py-2 font-normal">
                Name
              </th>
              <th scope="col" className="py-2 font-normal">
                <span className="sr-only">Kind</span>
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                Shows
              </th>
              <th scope="col" className="hidden py-2 pl-6 font-normal sm:table-cell">
                First
              </th>
              <th scope="col" className="hidden py-2 pl-6 font-normal sm:table-cell">
                Last
              </th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.href} className="border-b border-line">
                <td className="py-2 pr-4 font-display font-semibold">
                  <Link href={record.href} className={LIST_LINK}>
                    {record.label}
                  </Link>
                </td>
                <td className="py-2 pr-4 text-small text-body">{record.kindWord}</td>
                <td className="py-2 text-right font-semibold">{record.shows}</td>
                <td className="hidden py-2 pl-6 text-small text-body sm:table-cell">{record.first}</td>
                <td className="hidden py-2 pl-6 text-small text-body sm:table-cell">{record.last}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** A typed date: its shows, or one line that says it has none, with a link to its year (drawing `SearchNoShow`). */
function DateResults({ found }: { found: Found }) {
  const date = found.date;
  if (!date) return null;
  if (found.shows.length === 0) {
    return (
      <p className="text-body" role="status">
        {date.on ? "No show is known on this date." : `No show is known in ${date.words}.`}
        {date.year && (
          <>
            {" "}
            <Link href={date.year.href} className={LINK}>
              See all of {date.year.words}
            </Link>
          </>
        )}
      </p>
    );
  }
  return (
    <section aria-labelledby="results-date" className="flex flex-col gap-2">
      <CountedHeading id="results-date" count={countNote(found.shows.length, "show")}>
        {`Shows ${date.on ? "on" : "in"} ${date.words}`}
      </CountedHeading>
      <ShowsFound rows={found.listing.rows} packed={packFlags(found.listing.flags)} span={found.listing.span} />
    </section>
  );
}

/**
 * The results of a search (HSA-678): the records found first, as plain lists with their totals,
 * then the events with their shows, then the shows of the best match with their setlists under
 * the one filter row of the page. A date gives its shows, or one line when it has none.
 */
export function SearchResults({ text, found, records, best }: { text: string; found: Found; records: readonly FoundRecord[]; best: BestShows | null }) {
  if (isEmptyFound(found)) {
    return (
      <p className="text-body" role="status">
        Nothing found for “{text}”. {SEARCH_FINDS}
      </p>
    );
  }
  if (found.date) return <DateResults found={found} />;
  return (
    <div className="flex flex-col gap-8">
      {RECORD_GROUPS.map((group) => {
        const own = records.filter((record) => (group.kinds as readonly string[]).includes(record.kind));
        return own.length > 0 && <RecordTable key={group.key} id={`results-${group.key}`} heading={group.heading} records={own} />;
      })}
      {found.events.length > 0 && (
        <section aria-labelledby="results-events" className="flex flex-col gap-4">
          <CountedHeading id="results-events" count={`${found.events.length} found`}>
            Events
          </CountedHeading>
          {found.events.map((event) => (
            <div key={event.id} className="flex flex-col gap-2">
              <h3 className="font-semibold text-ink">{event.label}</h3>
              {/* Plain rows: the page has one filter row, the best match's. */}
              <ShowRows rows={event.listing.rows} flags={event.listing.flags} shown={new Set(event.listing.rows.map((row) => row.id))} />
            </div>
          ))}
        </section>
      )}
      {best && (
        <section aria-labelledby="results-best" className="flex flex-col">
          <CountedHeading id="results-best" count={countNote(best.shows.rows.length, "show")}>
            {bestHeading(best)}
          </CountedHeading>
          <FullSetlists shows={best.shows} filters={best.filters} ofOneBand={best.kind === "band"} mark={best.kind === "work" && best.record.slug ? songPageMarkStyle(best.record.slug) : null} />
        </section>
      )}
    </div>
  );
}
