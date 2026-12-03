import Link from "next/link";
import type { IndexedShow } from "@/lib/data/order";
import type { SameEvent } from "@/lib/data/shows/same-event";
import { eventLabel } from "@/lib/data/labels";
import { publicHref } from "@/lib/record-links";
import { dateWords, timeText } from "@/lib/data/wording";

/** One other show of the event: its date and time, linked to its page when it has one. */
function OtherShow({ show }: { show: IndexedShow }) {
  const time = timeText(show);
  const text = `${dateWords(show.dateYear, show.dateMonth, show.dateDay) ?? "Date not known"}${time ? ` (${time})` : ""}`;
  const href = publicHref("Show", show.slug);
  return <li>{href ? <Link href={href} className="underline">{text}</Link> : text}</li>;
}

/**
 * The other shows of the show's event (item 147): "Also at Furthur Festival 1997", then the same
 * name in other years. Nothing when the show has no event or the event has no other show.
 */
export function AlsoAt({ event, year }: { event: SameEvent | null; year: number | null }) {
  if (!event || (event.sameYear.length === 0 && event.otherYears.length === 0)) return null;
  const lists: [string, IndexedShow[]][] = [
    [`Also at ${eventLabel({ eventName: event.name, dateYear: year })}`, event.sameYear],
    [`${event.name} in other years`, event.otherYears],
  ];
  return (
    <section aria-label="Other shows of this event" className="flex flex-col gap-1 text-small text-body">
      {lists
        .filter(([, shows]) => shows.length > 0)
        .map(([title, shows]) => (
          <div key={title}>
            <h2 className="font-semibold text-ink">{title}</h2>
            <ul role="list">
              {shows.map((show) => (
                <OtherShow key={show.id} show={show} />
              ))}
            </ul>
          </div>
        ))}
    </section>
  );
}
