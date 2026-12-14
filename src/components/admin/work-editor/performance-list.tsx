"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { HINT_CLASS, SELECTED_ROW_CLASS } from "@/components/admin/ui/styles";
import { performanceHref } from "@/lib/admin-index";
import type { PassageState } from "@/lib/data/progress/rules";
import type { WorkPerformance } from "@/lib/data/shows/work-performances";
import { PASSAGE_STATE_WORDS, passageSquaresWords } from "@/lib/data/wording/passages";

/** One grid for the strip and every row: the date, the place (it gives way first), the squares. */
const GRID = "grid grid-cols-[7.75rem_minmax(0,1fr)_6rem] items-center gap-x-2.5";

/** A square in the switch's colours: Sung in the words colour, Not heard in the doubt tint, Not sung white with a border. */
const SQUARE_CLASS: Record<PassageState, string> = {
  sung: "border-kind-words bg-kind-words",
  notHeard: "border-doubt bg-doubt-tint",
  notSung: "border-ground-line bg-paper",
};

/** One square per place of the words version (HSA-535). Many places make the squares narrower, so the row stays one line. */
function Squares({ states }: { states: readonly PassageState[] | null }) {
  const words = passageSquaresWords(states);
  if (states === null || states.length === 0) return <span className="truncate text-small text-muted">{states === null ? "No version" : "No passages"}</span>;
  return (
    <span className="flex min-w-0 gap-0.5" title={words}>
      {states.map((state, at) => (
        <span key={at} aria-hidden="true" className={`h-3.5 min-w-0.5 max-w-3.5 flex-1 rounded-[3px] border ${SQUARE_CLASS[state]}`} />
      ))}
    </span>
  );
}

/** One performance: a link that opens its segment panel beside the list; the open one is the selected row. */
function PerformanceRow({ performance, href, selected }: { performance: WorkPerformance; href: string; selected: boolean }) {
  return (
    <li data-performance={performance.segmentId}>
      <Link
        href={href}
        scroll={false}
        aria-current={selected ? "true" : undefined}
        className={`${GRID} min-h-11 rounded-button px-2.5 text-ink no-underline ${selected ? SELECTED_ROW_CLASS : "hover:bg-panel"}`}
      >
        <span className="truncate text-small font-semibold tabular-nums">{performance.date}</span>
        <span className="flex min-w-0 items-baseline gap-2 text-small">
          <span className="min-w-0 truncate">{performance.place || "Place not known"}</span>
          {performance.runsInto ? (
            <span className="min-w-0 truncate text-green-dark" title={`runs into ${performance.runsInto}`}>
              &gt; runs into {performance.runsInto}
            </span>
          ) : null}
        </span>
        <Squares states={performance.squares} />
        <span className="sr-only">
          {performance.band ? `, ${performance.band}` : ""}. Words sung: {passageSquaresWords(performance.squares)}.
        </span>
      </Link>
    </li>
  );
}

/** What the squares' colours mean, in the switch's words. */
function Legend() {
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 border-t border-hairline px-4 py-2 text-small text-ground-muted">
      {(["sung", "notHeard", "notSung"] as const).map((state) => (
        <span key={state} className="inline-flex items-center gap-1">
          <span aria-hidden="true" className={`inline-block size-2.5 rounded-[2px] border ${SQUARE_CLASS[state]}`} />
          {PASSAGE_STATE_WORDS[state].toLowerCase()}
        </span>
      ))}
    </p>
  );
}

/**
 * "Every performance" (HSA-535), in the song's list card under "About this song": one row per
 * performance, oldest first, with the date (E or L for an early or late show), the place, "> runs
 * into …" when its segue is on, and a square per passage of its words version. A tap opens the
 * performance's segment panel beside the list (`?play=`); the open one is the selected row.
 */
export function PerformanceList({ title, performances, open }: { title: string; performances: readonly WorkPerformance[]; open: number | null }) {
  const path = usePathname();
  const params = useSearchParams();
  const query = new URLSearchParams(params.toString());
  return (
    <section aria-labelledby="every-performance" className="flex min-h-0 flex-col">
      <div className={`${GRID} border-b border-hairline bg-panel px-4.5 py-1.5 text-small font-semibold text-ground-muted`}>
        <h2 id="every-performance" className="m-0 text-small font-semibold">
          Every performance
        </h2>
        <span />
        <span>Words sung</span>
      </div>
      {performances.length === 0 ? (
        <p className={`${HINT_CLASS} px-4 py-3`}>No show has a segment of this song yet.</p>
      ) : (
        <ol aria-label={`Every performance of ${title}`} className="flex flex-col px-2 py-1">
          {performances.map((performance) => (
            <PerformanceRow key={performance.segmentId} performance={performance} href={performanceHref(path, query, performance.segmentId)} selected={performance.segmentId === open} />
          ))}
        </ol>
      )}
      <Legend />
    </section>
  );
}
