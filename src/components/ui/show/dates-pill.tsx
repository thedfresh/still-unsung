"use client";

import { useId, useState, type FormEvent, type MouseEvent } from "react";
import { decadeRows, pickYear, readTypedDates, TYPED_DATE_HELP, yearInstead, yearMark } from "@/lib/shows/date-picker";
import { datesInSentence, listFacts, NO_BROWSER_FILTER, yearCounts, yearsWithShows, type BrowserFilter, type DateFilter, type ShowFlags } from "@/lib/shows/show-filters";
import { yearPeriod } from "@/lib/shows/period";
import { showCountWords } from "@/lib/shows/show-list";
import { SMALL_LINK } from "@/components/ui/styles";
import { PillPanel } from "./pill-panels";
import { Chevron, Pill, PILL, PILL_ON } from "./pill";

// The Dates pill of the pill row and its picker (HSA-672; plan log, 2026-12-30, "Dates"). It
// replaces the two year pickers and the year chart (HSA-618). Every choice filters in place.

/** The props `usePanels` gives the pill that opens a panel. */
type OpenerProps = { onClick: () => void; "aria-expanded": boolean; "aria-controls": string | undefined; "data-pill": string };

/**
 * The Dates pill, first in the row: "Dates" and a chevron with no date; with a date, its words
 * ("1978", "1977–1979", "April 1978", "May 8") in dark gold, and an × that removes the date. The
 * focus goes back to the pill after the ×.
 */
export function DatesPill({ words, set, opener, onClear }: { words: string; set: boolean; opener: OpenerProps; onClear: () => void }) {
  if (!set) {
    return (
      <Pill on={false} {...opener}>
        {words}
        <Chevron className="text-gold-darker" />
      </Pill>
    );
  }
  const clear = (event: MouseEvent<HTMLButtonElement>) => {
    const row = event.currentTarget.closest("[role=search]");
    onClear();
    requestAnimationFrame(() => row?.querySelector<HTMLElement>('[data-pill="dates"]')?.focus());
  };
  return (
    <span className={`${PILL} ${PILL_ON} gap-0 px-0`}>
      <button type="button" {...opener} className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-l-pill pr-1 pl-3">
        {words}
        <Chevron />
      </button>
      <button type="button" aria-label={`Remove ${words}`} title="Remove" onClick={clear} className="inline-flex min-h-9 min-w-8 cursor-pointer items-center justify-center rounded-r-pill pr-2 pl-1 text-lead leading-none font-normal hover:bg-gold-dark">
        <span aria-hidden="true">×</span>
      </button>
    </span>
  );
}

const YEAR = "min-h-11 cursor-pointer rounded-control font-display text-base font-semibold tabular-nums sm:min-h-8 disabled:cursor-default disabled:text-muted disabled:font-normal";
const YEAR_MARKS = { end: "bg-gold-darker text-paper", inside: "bg-sand text-ink", none: "text-ink hover:bg-sand" } as const;

/**
 * The picker's years (HSA-672): one row for each decade with shows, and in it only the years with
 * shows. A click picks one year, a second year makes a range (`pickYear`). Each year is a button
 * that says its count under the other filters; a year with none of their shows is off, unless it is
 * the one chosen.
 */
function YearGrid({ flags, filter, onFilter }: { flags: readonly ShowFlags[]; filter: BrowserFilter; onFilter: (next: BrowserFilter) => void }) {
  const counts = new Map(yearCounts(flags, filter).map((one) => [one.year, one.count]));
  const id = useId();
  return (
    <div className="flex flex-col">
      {decadeRows(yearsWithShows(flags)).map((row) => (
        <div key={row.label} role="group" aria-labelledby={`${id}-${row.label}`} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-start border-t border-tan py-1">
          <span id={`${id}-${row.label}`} className="text-small leading-8 text-body">
            {row.label}
          </span>
          <span className="grid grid-cols-5 gap-0.5">
            {row.years.map((year) => {
              const mark = filter.on ? null : yearMark(filter.dates, year);
              const count = counts.get(year) ?? 0;
              return (
                <button
                  key={year}
                  type="button"
                  aria-pressed={mark !== null}
                  aria-label={`${year}, ${showCountWords(count)}`}
                  title={`${year}: ${showCountWords(count)}`}
                  disabled={count === 0 && mark === null}
                  onClick={() => onFilter({ ...filter, dates: pickYear(filter.on ? null : filter.dates, year), on: null })}
                  className={`${YEAR} ${YEAR_MARKS[mark ?? "none"]}`}
                >
                  {year}
                </button>
              );
            })}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * The box for a typed date (HSA-672): "1978", "1977 to 1979", "April 1978", "May 8, 1978", "May 8".
 * Enter applies it and closes the picker (`onDone`). A text it cannot read, or a date with no show,
 * leaves the filter as it was and says why in one line; a month or a day with no show offers its year
 * (`yearInstead`).
 */
function TypedDate({ flags, filter, onFilter, onDone }: { flags: readonly ShowFlags[]; filter: BrowserFilter; onFilter: (next: BrowserFilter) => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<{ text: string; year: number | null } | null>(null);
  const noteId = useId();
  const apply = (dates: DateFilter) => {
    setProblem(null);
    setText("");
    onFilter({ ...filter, ...dates });
    onDone();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const typed = readTypedDates(text);
    if (!typed) return setProblem({ text: TYPED_DATE_HELP, year: null });
    if (listFacts(flags, { ...NO_BROWSER_FILTER, ...typed }).shows === 0) {
      return setProblem({ text: `This list has no show ${datesInSentence(typed)}.`, year: yearInstead(typed, yearsWithShows(flags)) });
    }
    apply(typed);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <input
        type="search"
        aria-label="Type a date"
        aria-describedby={noteId}
        enterKeyHint="go"
        placeholder="1978, April 1978 or May 8"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setProblem(null);
        }}
        className="min-h-10 w-full rounded-pill border border-muted bg-paper px-4 text-ink pointer-coarse:text-base"
      />
      <p id={noteId} aria-live="polite" className={`text-small ${problem ? "text-ink" : "text-body"}`}>
        {problem?.text ?? "Pick a year, or two years for a range."}
        {problem?.year && (
          <>
            {" "}
            <button type="button" className={`${SMALL_LINK} cursor-pointer`} onClick={() => apply({ dates: yearPeriod(problem.year!), on: null })}>
              See all of {problem.year}
            </button>
          </>
        )}
      </p>
    </form>
  );
}

/** The Dates picker (HSA-672): the box for a typed date over the years by decade. On a phone it is a bottom sheet (`sheet`). */
export function DatesPanel({ id, flags, filter, sheet, onFilter, onDone }: { id: string; flags: readonly ShowFlags[]; filter: BrowserFilter; sheet: string | null; onFilter: (next: BrowserFilter) => void; onDone: () => void }) {
  return (
    <PillPanel id={id} label="Dates" sheet={sheet} onDone={onDone}>
      <TypedDate flags={flags} filter={filter} onFilter={onFilter} onDone={onDone} />
      <YearGrid flags={flags} filter={filter} onFilter={onFilter} />
    </PillPanel>
  );
}
