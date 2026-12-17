import Link from "next/link";
import type { IndexedShow } from "@/lib/data/order";
import type { SameEvent } from "@/lib/data/shows/same-event";
import { eventLabel } from "@/lib/data/labels";
import { publicHref } from "@/lib/record-links";
import { dateWords, timeText } from "@/lib/data/wording";
import { LINK } from "@/components/ui/styles";

/** Words linked to a page, or plain words when there is no page: the links of More shows and the journal. */
export function LinkOrText({ href, text }: { href: string | null; text: string }) {
  return href ? (
    <Link href={href} className={LINK}>
      {text}
    </Link>
  ) : (
    <>{text}</>
  );
}

/** One other show of the event: its date and time, linked to its page when it has one. */
function OtherShow({ show }: { show: IndexedShow }) {
  const time = timeText(show);
  const text = `${dateWords(show.dateYear, show.dateMonth, show.dateDay) ?? "Date not known"}${time ? ` (${time})` : ""}`;
  return (
    <li>
      <LinkOrText href={publicHref("Show", show.slug)} text={text} />
    </li>
  );
}

/** True when the show's event has another show, this year or in another. */
export function hasOtherEventShows(event: SameEvent | null): event is SameEvent {
  return event !== null && (event.sameYear.length > 0 || event.otherYears.length > 0);
}

/**
 * The other shows of the show's event (item 147): "Also at Furthur Festival 1997", then the same
 * name in other years, each list under its own small heading. Nothing when the show has no event
 * or the event has no other show. The page's "More shows" section holds it (HSA-567).
 */
export function AlsoAt({ event, year }: { event: SameEvent | null; year: number | null }) {
  if (!hasOtherEventShows(event)) return null;
  const lists: [string, IndexedShow[]][] = [
    [`Also at ${eventLabel({ eventName: event.name, dateYear: year })}`, event.sameYear],
    [`${event.name} in other years`, event.otherYears],
  ];
  return (
    <div className="flex flex-col gap-3">
      {lists
        .filter(([, shows]) => shows.length > 0)
        .map(([title, shows]) => (
          <div key={title}>
            <h3 className="text-small font-semibold text-ink">{title}</h3>
            <ul role="list" className="mt-1 flex flex-col gap-1">
              {shows.map((show) => (
                <OtherShow key={show.id} show={show} />
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
}
