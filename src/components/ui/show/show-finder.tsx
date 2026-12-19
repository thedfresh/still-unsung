"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { listHref } from "@/lib/lists/address";
import type { SearchParams } from "@/lib/lists/query";
import { BUTTON, LINK, SMALL_LINK } from "@/components/ui/styles";
import { groupThemeClass } from "@/lib/band-theme";
import { BAND_GROUPS, type BandGroup } from "@/lib/band-group";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { showCountWords, showListChips, SHOWS_LIST, yearRange, type ShowListChip } from "@/lib/shows/show-list";
import { KIND_CHOICES, KIND_KEYS, KIND_NAMES, type KindChoice, type KindKey } from "@/lib/shows/show-kinds";
import {
  bandCounts,
  browserFilterOf,
  hasAnyFilter,
  hasLinkFilter,
  NO_BROWSER_FILTER,
  shownIds,
  withBrowserFilter,
  yearOptions,
  type BrowserFilter,
  type ShowFlags,
} from "@/lib/shows/show-filters";
import { parseShowListQuery, yearsChosen, type ShowListQuery, type YearSpan } from "@/lib/validation/show-list";
import { ShowRows } from "./show-rows";

/** What the server sends the finder: the address's query, every loaded show as a row with its facts, and the ends of the years. */
export interface ShowFinderBase {
  query: ShowListQuery;
  rows: ShowRow[];
  flags: ShowFlags[];
  span: YearSpan | null;
}

/** The fields of an address, as the address parser reads them. */
function paramsOf(entries: Iterable<[string, string]>): SearchParams {
  const params: Record<string, string[]> = {};
  for (const [name, value] of entries) (params[name] ??= []).push(value);
  return params;
}

/** The hidden fields that keep the filters this form has no control for: those that only a link sets. */
function KeptFields({ query }: { query: ShowListQuery }) {
  const kept: [string, string][] = [];
  if (query.date && !yearRange(query.date)) kept.push(["date", query.date]);
  for (const key of ["song", "who", "place", "on"] as const) if (query[key]) kept.push([key, query[key]]);
  if (query.all) kept.push(["all", "1"]);
  return kept.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
}

const LABEL = "flex flex-col gap-0.5 text-small text-body";
const YEAR_SELECT = "h-12 min-w-0 rounded-control border border-muted bg-paper px-2 text-lead font-semibold text-ink tabular-nums";
const SMALL_SELECT = "h-9 min-w-0 rounded-control border border-muted bg-paper px-2 text-small text-ink";

/** The Years line: From and To, the years with shows and their counts; one year chosen links to its page. */
function YearsLine({ filter, options, span, onYears }: { filter: BrowserFilter; options: { year: number; count: number }[]; span: YearSpan | null; onYears: (years: BrowserFilter["years"]) => void }) {
  const from = filter.years?.from;
  const to = filter.years?.to;
  function pick(end: "from" | "to", text: string) {
    const year = text ? Number(text) : null;
    onYears(yearsChosen(end === "from" ? year : (from ?? null), end === "to" ? year : (to ?? null), span ?? undefined));
  }
  const select = (end: "from" | "to", value: number | undefined, empty: string) => (
    <label className={LABEL}>
      {end === "from" ? "From" : "To"}
      <select name={end} aria-label={end === "from" ? "From" : "To"} value={value ?? ""} onChange={(event) => pick(end, event.target.value)} className={`${YEAR_SELECT} w-full sm:w-40`}>
        <option value="">{empty}</option>
        {options.map((one) => (
          <option key={one.year} value={one.year}>
            {one.year} ({one.count})
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="flex flex-wrap items-end gap-3">
      <h2 className="mb-2 font-display text-lead font-semibold text-ink">Years</h2>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        {select("from", from, "Earliest")}
        {select("to", to, "Latest")}
      </div>
      {from !== undefined && from === to && (
        <Link href={`/shows/${from}`} prefetch={false} className={`${SMALL_LINK} mb-3`}>
          Open the {from} page →
        </Link>
      )}
    </div>
  );
}

/** The band chips: small, a colour dot, several at once. Check boxes, so they work with no JavaScript. */
function BandChips({ filter, flags, onBands }: { filter: BrowserFilter; flags: readonly ShowFlags[]; onBands: (bands: BandGroup[]) => void }) {
  return (
    <fieldset className="flex flex-wrap items-center gap-1.5">
      <legend className="sr-only">Bands</legend>
      {bandCounts(flags, filter).map((one) => ({ ...one, value: one.value as BandGroup })).map((chip) => (
        <label
          key={chip.value}
          className={`${groupThemeClass(chip.value)} inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-pill border px-2.5 text-small text-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-band-ink ${chip.chosen ? "border-ink bg-band-bg font-semibold" : "border-line bg-paper"}`}
        >
          <input
            type="checkbox"
            name="band"
            value={chip.value}
            checked={chip.chosen}
            onChange={() => onBands(chip.chosen ? filter.bands.filter((group) => group !== chip.value) : [...filter.bands, chip.value])}
            className="sr-only"
          />
          <span aria-hidden="true" className="size-2 rounded-full bg-band-bar" />
          {chip.label}
          <span className="font-normal text-muted tabular-nums">{chip.count}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** The Refine line: each kind of show Include, Leave out or Only, and the two check boxes. */
function RefineLine({ filter, onFilter }: { filter: BrowserFilter; onFilter: (filter: BrowserFilter) => void }) {
  const setKind = (key: KindKey, choice: KindChoice) => onFilter({ ...filter, kinds: { ...filter.kinds, [key]: choice } });
  const check = (key: "rec" | "setlist", label: string) => (
    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-small text-ink">
      <input type="checkbox" name={key} value="1" checked={filter[key]} onChange={() => onFilter({ ...filter, [key]: !filter[key] })} className="size-4 accent-gold-darker" />
      {label}
    </label>
  );
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2 border-t border-line pt-3">
      <p className="w-full text-small font-semibold uppercase tracking-wide text-muted sm:mb-2 sm:w-auto">Refine</p>
      <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto">
        {KIND_KEYS.map((key) => (
          <label key={key} className={LABEL}>
            {KIND_NAMES[key].label}
            <select name={key} aria-label={KIND_NAMES[key].label} value={filter.kinds[key]} onChange={(event) => setKind(key, event.target.value as KindChoice)} className={`${SMALL_SELECT} w-full sm:w-36`}>
              {KIND_CHOICES.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4">
        {check("rec", "With a recording")}
        {check("setlist", "With a setlist")}
      </div>
    </div>
  );
}

/** The browser filter without one chip's filter, or null for a chip that only the server applies. */
function withoutChip(chip: ShowListChip, query: ShowListQuery, filter: BrowserFilter): BrowserFilter | null {
  if (chip.key === "date") return yearRange(query.date) ? { ...filter, years: null } : null;
  if (filter.bands.includes(chip.key as BandGroup)) return { ...filter, bands: filter.bands.filter((group) => group !== chip.key) };
  if ((KIND_KEYS as readonly string[]).includes(chip.key)) return { ...filter, kinds: { ...filter.kinds, [chip.key]: "in" } };
  if (chip.key === "rec") return { ...filter, rec: false };
  if (chip.key === "setlist") return { ...filter, setlist: false };
  return null;
}

const CHIP = "inline-flex min-h-8 items-center gap-1 rounded-pill border border-line bg-band-bg px-3 text-small text-ink hover:border-ink";

/** The chips of the active filters, each removable, "Start over", and the count. */
function ActiveFilters({ query, filter, total, onFilter }: { query: ShowListQuery; filter: BrowserFilter; total: number; onFilter: (filter: BrowserFilter) => void }) {
  const chips = showListChips(query);
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
      <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
        {chips.map((chip) => {
          const next = withoutChip(chip, query, filter);
          return (
            <li key={chip.key}>
              {next ? (
                <button type="button" onClick={() => onFilter(next)} aria-label={`Remove ${chip.label}`} className={`${CHIP} cursor-pointer`}>
                  {chip.label} <span aria-hidden="true">×</span>
                </button>
              ) : (
                <Link href={chip.href} scroll={false} aria-label={`Remove ${chip.label}`} className={CHIP}>
                  {chip.label} <span aria-hidden="true">×</span>
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {hasLinkFilter(query) ? (
        <Link href="/shows" scroll={false} className={`${LINK} text-small`}>
          Start over
        </Link>
      ) : (
        <button type="button" onClick={() => onFilter(NO_BROWSER_FILTER)} className={`${LINK} cursor-pointer text-small`}>
          Start over
        </button>
      )}
      <p role="status" className="ml-auto text-body">
        {total === 0 ? "No show matches." : <strong className="text-ink">{showCountWords(total)}</strong>}
      </p>
    </div>
  );
}

/**
 * The shows page's finder (HSA-592): a compact form, Years first, then the band chips, then a
 * Refine line, and no list until a filter is set. The list follows the form at once, in the
 * browser: every loaded show is a row with its facts, and the finder draws only the rows that
 * pass (`src/lib/shows/show-filters.ts`). The address follows with `history.replaceState`. The
 * form is a GET form: with no JavaScript, its "List shows" button sends it.
 */
export function ShowFinder({ base }: { base: ShowFinderBase }) {
  // The filter starts from the address, which a page restored from a cache may hold apart from what the server drew.
  const search = useSearchParams();
  const [filter, setFilter] = useState<BrowserFilter>(() => browserFilterOf(parseShowListQuery(paramsOf(search.entries()), base.span ?? undefined)));
  // The finder writes its own address (`replaceState`), and the router reports each write back through
  // `useSearchParams`, perhaps late. An address the finder wrote never resets it. Any other address (Start over, the
  // site's Shows link, Back) is a navigation: the finder takes that address's filter.
  const here = new URLSearchParams(search.toString()).toString();
  const [seen, setSeen] = useState(here);
  const [written, setWritten] = useState<string[]>([]);
  if (here !== seen) {
    setSeen(here);
    const at = written.indexOf(here);
    if (at >= 0) setWritten(written.slice(at + 1));
    else {
      setWritten([]);
      setFilter(browserFilterOf(parseShowListQuery(paramsOf(search.entries()), base.span ?? undefined)));
    }
  }
  const query = withBrowserFilter(base.query, filter);
  const shown = shownIds(base.flags, filter);
  const listing = hasAnyFilter(base.query, filter);

  function change(next: BrowserFilter) {
    setFilter(next);
    const href = listHref(SHOWS_LIST, withBrowserFilter(base.query, next));
    setWritten((was) => [...was.slice(-9), new URLSearchParams(href.split("?")[1] ?? "").toString()]);
    window.history.replaceState(window.history.state, "", href);
  }

  return (
    <div className="flex flex-col gap-4">
      <form action="/shows" method="get" role="search" aria-label="Find shows" onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-3 rounded-card border border-line bg-paper p-3 shadow-soft sm:p-4">
        <KeptFields query={base.query} />
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <YearsLine filter={filter} options={yearOptions(base.flags, filter)} span={base.span} onYears={(years) => change({ ...filter, years })} />
          <BandChips filter={filter} flags={base.flags} onBands={(bands) => change({ ...filter, bands: BAND_GROUPS.filter((group) => bands.includes(group)) })} />
        </div>
        <RefineLine filter={filter} onFilter={change} />
        <noscript>
          <button type="submit" className={BUTTON}>
            List shows
          </button>
        </noscript>
      </form>
      {listing ? (
        <>
          <ActiveFilters query={query} filter={filter} total={shown.size} onFilter={change} />
          <ShowRows rows={base.rows} flags={base.flags} shown={shown} />
        </>
      ) : (
        <p className="text-body">Choose years, a band or a kind of show to list shows.</p>
      )}
    </div>
  );
}

