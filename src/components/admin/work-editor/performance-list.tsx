"use client";

import { AdminLink } from "@/components/admin/ui/admin-link";
import { usePathname, useSearchParams } from "next/navigation";
import { HINT_CLASS, SELECTED_ROW_CLASS } from "@/components/admin/ui/styles";
import { performanceHref } from "@/lib/admin-index";
import type { PassageState, PerformanceSquares } from "@/lib/data/progress/rules";
import type { WorkPerformance } from "@/lib/data/shows/work-performances";
import { PASSAGE_STATE_WORDS, passageSquaresWords, performanceTagNote, squaresSummaryWords, SQUARES_SHOWN_UP_TO, UNSAVED_SHOW_WORDS, everyPerformanceWords } from "@/lib/data/wording/passages";

/** One grid for the strip and every row: the date, the place (it gives way first), the squares. */
const GRID = "grid grid-cols-[7.75rem_minmax(0,1fr)_6rem] items-center gap-x-2.5";

/** A square in the switch's colours: Sung in the words colour, Not heard in the doubt tint, Not sung white with a border. */
const SQUARE_CLASS: Record<PassageState, string> = {
  sung: "border-kind-words bg-kind-words",
  notHeard: "border-doubt bg-doubt-tint",
  notSung: "border-ground-line bg-paper",
};

/** What a row shows in place of squares: no version, no passages, an order the squares cannot show, another version in the draft. */
const NO_SQUARES_WORDS = { none: "No version", empty: "No passages", order: "order", "new version": "New version" } as const;

/**
 * One square per place of the words version (HSA-535). The squares share the column and shrink
 * to fit, with no smallest width; with more than `SQUARES_SHOWN_UP_TO` places the row says
 * "12 of 30 sung" in place of squares too thin to read.
 */
function Squares({ squares }: { squares: PerformanceSquares | "new version" }) {
  if (squares === null || squares === "order" || squares === "new version" || squares.length === 0) {
    const key = squares === null ? "none" : Array.isArray(squares) ? "empty" : squares;
    return (
      // The sand ground's muted ink: the grey one is under 4.5:1 on the selected row's tint (HSA-542).
      <span data-squares={key} className="truncate text-small text-ground-muted" title={key === "order" ? performanceTagNote("order") : undefined}>
        {NO_SQUARES_WORDS[key]}
      </span>
    );
  }
  const words = passageSquaresWords(squares);
  if (squares.length > SQUARES_SHOWN_UP_TO) {
    return (
      <span data-squares="count" className="truncate text-small tabular-nums text-ground-muted" title={words}>
        {squaresSummaryWords(squares)}
      </span>
    );
  }
  return (
    <span data-squares="strip" className="flex min-w-0 gap-px" title={words}>
      {squares.map((state, at) => (
        <span key={at} data-state={state} aria-hidden="true" className={`h-3.5 min-w-0 max-w-3.5 flex-1 rounded-[3px] border ${SQUARE_CLASS[state]}`} />
      ))}
    </span>
  );
}

/** The words a screen reader hears for a row's squares. */
function squaresWords(squares: PerformanceSquares | "new version"): string {
  if (squares === "order") return "the passages leave the version's order";
  if (squares === "new version") return "another words version, not saved yet";
  return passageSquaresWords(squares);
}

interface RowProps {
  performance: WorkPerformance;
  href: string;
  selected: boolean;
  /** True when the row's show holds an unsaved draft. */
  unsaved: boolean;
  squares: PerformanceSquares | "new version";
}

/** One performance: a link that opens its segment panel beside the list; the open one is the selected row. */
function PerformanceRow({ performance, href, selected, unsaved, squares }: RowProps) {
  return (
    <li data-performance={performance.segmentId}>
      <AdminLink
        href={href}
        scroll={false}
        aria-current={selected ? "true" : undefined}
        className={`${GRID} min-h-11 rounded-button px-2.5 text-ink no-underline ${selected ? SELECTED_ROW_CLASS : "hover:bg-panel"}`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-small font-semibold tabular-nums">{performance.date}</span>
          {unsaved ? <span data-unsaved aria-hidden="true" title={UNSAVED_SHOW_WORDS} className="size-2 rounded-full bg-unsaved" /> : null}
        </span>
        <span className="flex min-w-0 items-baseline gap-2 text-small">
          <span className="min-w-0 truncate">{performance.place || "Place not known"}</span>
          {performance.tag ? (
            <span data-tag={performance.tag} title={performanceTagNote(performance.tag)} className="min-w-0 truncate rounded-full border border-hairline px-1.5 text-label text-ground-muted">
              {performance.tag}
            </span>
          ) : null}
          {performance.runsInto ? (
            <span className="min-w-0 truncate text-green-dark" title={`runs into ${performance.runsInto}`}>
              &gt; runs into {performance.runsInto}
            </span>
          ) : null}
        </span>
        <Squares squares={squares} />
        <span className="sr-only">
          {performance.band ? `, ${performance.band}` : ""}
          {performance.tag ? `, ${performance.tag}` : ""}. Words sung: {squaresWords(squares)}.{unsaved ? ` ${UNSAVED_SHOW_WORDS}.` : ""}
        </span>
      </AdminLink>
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

interface Props {
  title: string;
  performances: readonly WorkPerformance[];
  open: number | null;
  /** True when the show holds an unsaved draft: its rows get the changed dot. */
  hasDraft?: (showId: number) => boolean;
  /** The open show's rows as its draft has them, by the segment's ID: they win over the stored squares. */
  liveSquares?: Readonly<Record<number, PerformanceSquares | "new version">>;
}

/**
 * "Every performance · N" (HSA-535), in the song's list card under "About this song": one row
 * per segment of the song, oldest first, with the date (E or L for an early or late show), the
 * place, "> runs into …" when its segue is on, and a square per passage of its words version. A
 * row the header's count leaves out says why ("private", "fragment", "not counted"). A row whose
 * show holds an unsaved draft has the changed dot. A tap opens the performance's segment panel
 * beside the list (`?play=`); the open one is the selected row.
 */
export function PerformanceList({ title, performances, open, hasDraft = () => false, liveSquares = {} }: Props) {
  const path = usePathname();
  const params = useSearchParams();
  const query = new URLSearchParams(params.toString());
  return (
    <section aria-labelledby="every-performance" className="flex min-h-0 flex-col">
      <div className={`${GRID} border-b border-hairline bg-panel px-4.5 py-1.5 text-small font-semibold text-ground-muted`}>
        <h2 id="every-performance" className="m-0 truncate text-small font-semibold">
          {everyPerformanceWords(performances.length)}
        </h2>
        <span />
        <span>Words sung</span>
      </div>
      {performances.length === 0 ? (
        <p className={`${HINT_CLASS} px-4 py-3`}>No show has a segment of this song yet.</p>
      ) : (
        <ol aria-label={`Every performance of ${title}`} className="flex flex-col px-2 py-1">
          {performances.map((performance) => (
            <PerformanceRow
              key={performance.segmentId}
              performance={performance}
              href={performanceHref(path, query, performance.segmentId)}
              selected={performance.segmentId === open}
              unsaved={hasDraft(performance.showId)}
              squares={Object.hasOwn(liveSquares, performance.segmentId) ? liveSquares[performance.segmentId] : performance.squares}
            />
          ))}
        </ol>
      )}
      <Legend />
    </section>
  );
}
