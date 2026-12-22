import Link from "next/link";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import type { PublicShowLink } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";

const LINK =
  "flex min-h-11 min-w-0 items-center gap-2 rounded-full border border-line bg-paper px-3.5 py-1 text-body shadow-card hover:border-band-bar hover:text-ink";

/**
 * The two lines of a pill: the date (and label), then the venue, each with its "?" mark. Each ends in "…" when it is too
 * long. A screen reader hears "Previous show: 1983-12-17 (Late), Corte Madera".
 */
function PillWords({ show, side }: { show: PublicShowLink; side: "previous" | "next" }) {
  return (
    <span className={`flex min-w-0 flex-col leading-tight ${side === "next" ? "items-end text-right" : ""}`.trim()}>
      <span className="flex max-w-full items-center text-small font-semibold text-ink tabular-nums">
        <span className="truncate">
          <span className="sr-only">{side === "next" ? "Next show: " : "Previous show: "}</span>
          {show.date}
        </span>
        <UncertainMark doubt={show.dateDoubt} />
        {show.place && <span className="sr-only">, </span>}
      </span>
      {show.place && (
        <span className="flex max-w-full items-center text-label">
          <span className="truncate">{show.place}</span>
          <UncertainMark doubt={show.placeDoubt} />
        </span>
      )}
    </span>
  );
}

/**
 * The previous and the next public show in the one show order (HSA-441), as pills at the top of
 * the header and at the foot of the page. Each pill names its target on two lines, the date (and
 * time), then the venue (HSA-567); never a song count. Screen-reader text adds "Previous show"
 * or "Next show" and the comma, so the link's name is a sentence (`PillWords`). The two sit
 * on one line at every width: the words shorten with an ellipsis, and each link is at least 44 px
 * high. At the first or last show the missing link is left out, not drawn as a dead link. Plain
 * links, so Back returns to the show.
 */
export function ShowNeighbours({ prev, next, where }: { prev: PublicShowLink | null; next: PublicShowLink | null; where: "top" | "bottom" }) {
  if (!prev && !next) return null;
  return (
    <nav aria-label={`Neighbouring shows (${where})`} data-show-neighbours={where} className="flex min-w-0 flex-1 items-center justify-between gap-2">
      {prev ? (
        <Link href={publicHref("Show", prev.slug) ?? "/"} rel="prev" className={`${LINK} mr-auto max-w-[calc(50%-0.25rem)]`}>
          <span aria-hidden="true">‹</span>
          <PillWords show={prev} side="previous" />
        </Link>
      ) : null}
      {next ? (
        <Link href={publicHref("Show", next.slug) ?? "/"} rel="next" className={`${LINK} ml-auto max-w-[calc(50%-0.25rem)]`}>
          <PillWords show={next} side="next" />
          <span aria-hidden="true">›</span>
        </Link>
      ) : null}
    </nav>
  );
}
