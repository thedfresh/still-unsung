import Link from "next/link";
import type { Found } from "@/lib/data/search";
import { KIND_WORDS } from "@/lib/data/search";
import type { ShowResult } from "@/lib/data/search";
import { LINK } from "@/components/ui/styles";

/** One show: its date line as a link, the band, and the mark when it does not count. */
function ShowItem({ show }: { show: ShowResult }) {
  return (
    <li className="flex flex-col gap-1 border-b border-line py-2">
      <span>
        {show.href ? (
          <Link href={show.href} className={LINK}>
            {show.label}
          </Link>
        ) : (
          show.label
        )}
        {show.band && <span className="text-body"> · {show.band}</span>}
      </span>
      {show.notice && <span className="text-small font-semibold text-ink">{show.notice}</span>}
    </li>
  );
}

/** The results of a search: the date page, the records by kind and the shows of each event. Every list is plain links. */
export function SearchResults({ text, found }: { text: string; found: Found }) {
  const empty = found.groups.length === 0 && found.events.length === 0 && found.shows.length === 0 && !found.date;
  if (empty) {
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
              All the shows the archive counts in {found.date.words}
            </Link>
          </p>
          {found.shows.length === 0 ? (
            <p className="text-body">The archive lists no show for {found.date.words}.</p>
          ) : (
            <ul>
              {found.shows.map((show) => (
                <ShowItem key={show.id} show={show} />
              ))}
            </ul>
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
                <Link href={item.href} className={LINK}>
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
          <ul>
            {event.shows.map((show) => (
              <ShowItem key={show.id} show={show} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
