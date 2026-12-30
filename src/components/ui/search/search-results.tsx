import { packFlags } from "@/lib/shows/show-filters";
import Link from "next/link";
import type { Found } from "@/lib/data/search";
import { KIND_WORDS } from "@/lib/data/search";
import { island } from "@/components/ui/island";
import { FoundShows } from "@/components/ui/show/found-shows";
import { LINK, LIST_LINK } from "@/components/ui/styles";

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

/** The results of a search: the date page, the records by kind and the shows of each event. Every list is plain links. */
export function SearchResults({ text, found }: { text: string; found: Found }) {
  if (isEmptyFound(found)) {
    return (
      <p className="text-body" role="status">
        Nothing found for “{text}”. The search looks at names and dates only. Try part of a song, person, band, place or event name, or a date such as 1978-07-15.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {found.date && (
        <section aria-labelledby="results-date" className="flex flex-col gap-2">
          <h2 id="results-date" className="text-lead font-semibold text-ink">
            Shows on this date
          </h2>
          <p>
            <Link href={found.date.href} className={LINK}>
              All the shows {found.date.on ? "on" : "in"} {found.date.words}
            </Link>
          </p>
          {found.shows.length === 0 ? (
            <p className="text-body">The archive lists no show for {found.date.words}.</p>
          ) : (
            <ShowsFound rows={found.listing.rows} packed={packFlags(found.listing.flags)} span={found.listing.span} />
          )}
        </section>
      )}
      {found.groups.map((group) => (
        <section key={group.kind} aria-labelledby={`results-${group.kind}`} className="flex flex-col gap-2">
          <h2 id={`results-${group.kind}`} className="text-lead font-semibold text-ink">
            {KIND_WORDS[group.kind]?.many}
          </h2>
          <ul>
            {group.items.map((item) => (
              <li key={item.href} className="border-b border-line py-2">
                <Link href={item.href} className={LIST_LINK}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {found.events.map((event) => (
        <section key={event.id} aria-labelledby={`results-event-${event.id}`} className="flex flex-col gap-2">
          <h2 id={`results-event-${event.id}`} className="text-lead font-semibold text-ink">
            Event: {event.label}
          </h2>
          <ShowsFound rows={event.listing.rows} packed={packFlags(event.listing.flags)} span={event.listing.span} />
        </section>
      ))}
    </div>
  );
}
