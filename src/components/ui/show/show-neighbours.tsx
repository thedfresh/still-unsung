import Link from "next/link";
import type { PublicShowLink } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";

const LINK =
  "flex min-h-11 min-w-0 items-center gap-1.5 rounded-full border border-line bg-paper px-3.5 text-small font-medium text-body shadow-card hover:border-band-bar hover:text-ink";

/**
 * The previous and the next public show in the one show order (HSA-441), at the top and at the
 * foot of the page. Each link names its target ("‹ 1983-12-17, Corte Madera"); the screen-reader
 * text adds "Previous show" or "Next show". The two sit on one line at every width: the names
 * shorten with an ellipsis, and each link is at least 44 px high. At the first or last show the
 * missing link is left out, not drawn as a dead link. Plain links, so Back returns to the show.
 */
export function ShowNeighbours({ prev, next, where }: { prev: PublicShowLink | null; next: PublicShowLink | null; where: "top" | "bottom" }) {
  if (!prev && !next) return null;
  return (
    <nav aria-label={`Neighbouring shows (${where})`} data-show-neighbours={where} className="flex min-w-0 flex-1 items-center justify-between gap-2">
      {prev ? (
        <Link href={publicHref("Show", prev.slug) ?? "/"} rel="prev" className={`${LINK} mr-auto max-w-[calc(50%-0.25rem)]`}>
          <span aria-hidden="true">‹</span>
          <span className="sr-only">Previous show: </span>
          <span className="truncate">{prev.label}</span>
        </Link>
      ) : null}
      {next ? (
        <Link href={publicHref("Show", next.slug) ?? "/"} rel="next" className={`${LINK} ml-auto max-w-[calc(50%-0.25rem)]`}>
          <span className="sr-only">Next show: </span>
          <span className="truncate">{next.label}</span>
          <span aria-hidden="true">›</span>
        </Link>
      ) : null}
    </nav>
  );
}
