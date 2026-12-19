"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { listHref } from "@/lib/lists/address";
import type { SearchParams } from "@/lib/lists/query";
import { BUTTON, LINK } from "@/components/ui/styles";
import { bandButtonWords, changedSwitches, moreButtonWords, showCountWords, showListChips, SHOWS_LIST, yearRange, yearsButtonWords, type ShowListChip } from "@/lib/shows/show-list";
import {
  bandCounts,
  browserFilterOf,
  NO_BROWSER_FILTER,
  sameFilter,
  shownIds,
  withBrowserFilter,
  yearCounts,
  type BrowserFilter,
  type ShowFlags,
} from "@/lib/shows/show-filters";
import { parseShowListQuery, type ShowListQuery, type YearSpan } from "@/lib/validation/show-list";
import { BandPanel, MorePanel, YearsPanel, type ShowFilterData } from "./show-filter-panels";

export type { ShowFilterData } from "./show-filter-panels";

/** What the server sends the bar (HSA-591): the address's query, the facts of every loaded show, and the ends of the years. */
export interface ShowListBase {
  query: ShowListQuery;
  flags: ShowFlags[];
  span: YearSpan | null;
}

/** The fields of a form (or an address), as the address parser reads them. */
function paramsOf(entries: Iterable<[string, FormDataEntryValue]>): SearchParams {
  const params: Record<string, string[]> = {};
  for (const [name, value] of entries) if (typeof value === "string") (params[name] ??= []).push(value);
  return params;
}

/** The address of the form's fields (HSA-584): read as the address would read them, then written in the one order, page 1. */
export function filterHref(data: FormData, span: YearSpan | null): string {
  return listHref(SHOWS_LIST, { ...parseShowListQuery(paramsOf(data), span ?? undefined), page: 1 });
}

/** The browser filters a form's fields hold. */
function filterOfForm(form: HTMLFormElement, span: YearSpan | null): BrowserFilter {
  return browserFilterOf(parseShowListQuery(paramsOf(new FormData(form)), span ?? undefined));
}

/** The hidden fields that keep the filters this form has no control for: those that only a link sets. */
function KeptFields({ query }: { query: ShowListQuery }) {
  const kept: [string, string][] = [];
  if (query.date && !yearRange(query.date)) kept.push(["date", query.date]);
  for (const key of ["song", "who", "place", "on"] as const) if (query[key]) kept.push([key, query[key]]);
  if (query.all) kept.push(["all", "1"]);
  return kept.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
}

/** True when the query holds a filter that only the server applies: removing it loads the list again. */
function hasServerFilter(query: ShowListQuery): boolean {
  return Boolean((query.date && !yearRange(query.date)) || query.song || query.who || query.place || query.on || query.all);
}

/** The button of a panel: a `<summary>`, so a panel opens with no JavaScript. */
const SUMMARY = "flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-control border border-line bg-paper px-3 font-medium text-ink hover:border-ink [&::-webkit-details-marker]:hidden";
const SUMMARY_ACTIVE = "border-ink bg-band-bg font-semibold";

/** The count beside the buttons. */
function Count({ total }: { total: number }) {
  return (
    <p role="status" className="ml-auto text-body">
      {total === 0 ? "No show matches." : showCountWords(total)}
    </p>
  );
}

/** The Apply button with no JavaScript: with it, the form applies each change at once. */
function NoScriptApply() {
  return (
    <noscript>
      <button type="submit" className={`${BUTTON} mt-3`}>
        Apply
      </button>
    </noscript>
  );
}

/** Closes the open panel of `root` on a click outside it or on Escape, and keeps one panel open at a time. */
function usePanels(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const panels = () => [...element.querySelectorAll<HTMLDetailsElement>("details[data-panel]")];
    function onPointer(event: PointerEvent) {
      for (const panel of panels()) if (panel.open && !panel.contains(event.target as Node)) panel.open = false;
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      for (const panel of panels()) {
        if (!panel.open) continue;
        panel.open = false;
        panel.querySelector("summary")?.focus();
      }
    }
    function onToggle(event: Event) {
      const opened = event.target as HTMLDetailsElement;
      if (opened.open) for (const panel of panels()) if (panel !== opened) panel.open = false;
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    element.addEventListener("toggle", onToggle, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      element.removeEventListener("toggle", onToggle, true);
    };
  }, [root]);
}

/** Sets the year boxes of a form. */
function setYearBoxes(form: HTMLFormElement | null, from: number, to: number) {
  if (!form) return;
  for (const [name, year] of [["from", from], ["to", to]] as const) {
    const box = form.elements.namedItem(name);
    if (box instanceof HTMLInputElement) box.value = String(year);
  }
}

/** Show the cards that pass and hide the rest, and hide each year section with no card in view (HSA-591). */
function applyToPage(shown: ReadonlySet<number>) {
  for (const card of document.querySelectorAll<HTMLElement>("[data-show]")) card.hidden = !shown.has(Number(card.dataset.show));
  for (const section of document.querySelectorAll<HTMLElement>("[data-show-section]")) section.hidden = section.querySelector("[data-show]:not([hidden])") === null;
}

/** What one of the two forms (the wide bar, the phone's sheet) needs from the bar. */
interface FormProps {
  data: ShowFilterData;
  formKey: number;
  /** Apply the form's fields. */
  onForm: (form: HTMLFormElement) => void;
  onClearAll: () => void;
}

/**
 * The shared form: a GET form, so every filter is an address and works with no JavaScript. With
 * JavaScript a check box or switch applies at once, a year box on Enter or when it loses focus,
 * and a tap on the chart's second year; nothing goes to the server (HSA-591).
 */
function useFilterForm({ data, onForm }: Pick<FormProps, "data" | "onForm">) {
  const form = useRef<HTMLFormElement>(null);
  usePanels(form);
  const handlers = {
    onChange(event: FormEvent<HTMLFormElement>) {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "text") return;
      onForm(event.currentTarget);
    },
    // A form with two text boxes and no submit button has no Enter of its own: a year box applies on Enter here.
    onKeyDown(event: ReactKeyboardEvent<HTMLFormElement>) {
      if (event.key === "Enter" && event.target instanceof HTMLInputElement && event.target.type === "text") {
        event.preventDefault();
        onForm(event.currentTarget);
      }
    },
    onBlur(event: FormEvent<HTMLFormElement>) {
      if (event.target instanceof HTMLInputElement && event.target.type === "text") onForm(event.currentTarget);
    },
    onSubmit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      onForm(event.currentTarget);
    },
  };
  const onPick = (from: number, to: number, done: boolean) => {
    setYearBoxes(form.current, from, to);
    if (done && form.current) onForm(form.current);
  };
  const onAllBands = () => {
    for (const box of form.current?.querySelectorAll<HTMLInputElement>('input[name="band"]') ?? []) box.checked = false;
    if (form.current) onForm(form.current);
  };
  return { form, handlers, onPick, onAllBands, span: data.span };
}

const FORM_PROPS = { action: "/shows", method: "get", role: "search", "aria-label": "Filter the shows" } as const;

/** The bar at 768 px and wider: Years, Band and More filters, each a panel over the list, and the count. */
function WideBar(props: FormProps) {
  const { data, formKey } = props;
  const { form, handlers, onPick, onAllBands } = useFilterForm(props);
  const { query } = data;
  const panel = (title: string, active: boolean, body: ReactNode, wide = false) => (
    <details data-panel className="relative">
      <summary className={`${SUMMARY} ${active ? SUMMARY_ACTIVE : ""}`}>
        {title} <span aria-hidden="true">▾</span>
      </summary>
      <div className={`absolute left-0 top-full z-30 mt-2 rounded-card border border-line bg-paper p-4 shadow-soft ${wide ? "w-[28rem]" : "w-72"}`}>
        {body}
        <NoScriptApply />
      </div>
    </details>
  );
  return (
    <form key={formKey} ref={form} {...FORM_PROPS} {...handlers} className="hidden items-center gap-2 md:flex">
      <KeptFields query={query} />
      {panel(yearsButtonWords(query), yearRange(query.date) !== null, <YearsPanel data={data} id="bar" onPick={onPick} />, true)}
      {panel(bandButtonWords(query), query.band.length > 0, <BandPanel data={data} id="bar" onAllBands={onAllBands} />)}
      {panel(moreButtonWords(query), changedSwitches(query) > 0, <MorePanel data={data} id="bar" />)}
      <Count total={data.total} />
    </form>
  );
}

/** "Clear all": in the browser when only browser filters are set, else a link to the plain list. */
function ClearAll({ query, onClearAll, className }: { query: ShowListQuery; onClearAll: () => void; className: string }) {
  if (hasServerFilter(query)) {
    return (
      <Link href="/shows" scroll={false} className={className}>
        Clear all
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClearAll} className={`${className} cursor-pointer`}>
      Clear all
    </button>
  );
}

/** The phone's bar: one "Filters (n)" button that opens a bottom sheet with every control, closed by "Show N shows". */
function PhoneBar(props: FormProps & { active: number }) {
  const { data, formKey, active, onClearAll } = props;
  const { form, handlers, onPick, onAllBands } = useFilterForm(props);
  const sheet = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (sheet.current) sheet.current.open = false;
  };
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    handlers.onSubmit(event);
    close();
  }
  const section = (title: string, body: ReactNode) => (
    <section className="flex flex-col gap-2 border-t border-line pt-3">
      <h2 className="text-small font-semibold text-muted">{title}</h2>
      {body}
    </section>
  );
  return (
    <form key={formKey} ref={form} {...FORM_PROPS} {...handlers} onSubmit={onSubmit} className="flex items-center gap-3 md:hidden">
      <KeptFields query={data.query} />
      <details data-panel ref={sheet}>
        <summary className={`${SUMMARY} ${active > 0 ? SUMMARY_ACTIVE : ""}`}>{active > 0 ? `Filters (${active})` : "Filters"}</summary>
        <div className="fixed inset-0 z-40 bg-ink/30" aria-hidden="true" onClick={close} />
        <div className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col gap-3 overflow-y-auto rounded-t-card border-t border-line bg-paper p-4 shadow-soft">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-ink">Filters</h2>
            <ClearAll query={data.query} onClearAll={onClearAll} className={`${LINK} inline-flex min-h-11 items-center text-small`} />
          </div>
          {section("Years", <YearsPanel data={data} id="sheet" onPick={onPick} />)}
          {section("Band", <BandPanel data={data} id="sheet" onAllBands={onAllBands} />)}
          {section("More filters", <MorePanel data={data} id="sheet" />)}
          <button type="submit" className={BUTTON}>
            {data.total === 0 ? "No show matches" : `Show ${showCountWords(data.total)}`}
          </button>
        </div>
      </details>
      <Count total={data.total} />
    </form>
  );
}

/** The browser filter without one chip's filter, or null for a chip that only the server applies. */
function withoutChip(chip: ShowListChip, query: ShowListQuery, filter: BrowserFilter): BrowserFilter | null {
  if (chip.key === "date") return yearRange(query.date) ? { ...filter, years: null } : null;
  if (filter.bands.includes(chip.key as BrowserFilter["bands"][number])) return { ...filter, bands: filter.bands.filter((group) => group !== chip.key) };
  if (chip.key === "studio") return { ...filter, studio: true };
  if (chip.key === "interviews") return { ...filter, interviews: true };
  if (chip.key === "rec") return { ...filter, rec: false };
  if (chip.key === "setlist") return { ...filter, setlist: false };
  return null;
}

const CHIP = "inline-flex min-h-9 items-center gap-1 rounded-pill border border-ink bg-band-bg px-3 text-small text-ink hover:bg-paper";

/**
 * The chips of the active filters, each removable, and "Clear all". A browser filter's chip
 * removes it in the browser; a link's filter (a song, a place…) is a link to the list without it.
 * With no `onFilter` (no browser filters), every chip is a link.
 */
export function FilterChips({ query, filter, onFilter, onClearAll }: { query: ShowListQuery; filter?: BrowserFilter; onFilter?: (filter: BrowserFilter) => void; onClearAll?: () => void }) {
  const chips = showListChips(query);
  if (chips.length === 0) return null;
  return (
    <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => {
        const next = filter && onFilter ? withoutChip(chip, query, filter) : null;
        return (
          <li key={chip.key}>
            {next && onFilter ? (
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
      <li>
        <ClearAll query={query} onClearAll={onClearAll ?? (() => undefined)} className={`${LINK} inline-flex min-h-9 items-center text-small`} />
      </li>
    </ul>
  );
}


/**
 * The shows page's filter bar (HSA-584, HSA-591): one row of Years, Band and More filters at 768 px
 * and wider, one "Filters (n)" button with a bottom sheet on a phone, and the chips under it. Years,
 * Band and the switches filter in the browser: the cards of every loaded show are on the page, and
 * the bar hides those that do not pass (`src/lib/shows/show-filters.ts`), with the count, the year
 * chart and the band counts worked out from the shows' facts. The address follows with
 * `history.replaceState`. Both forms are GET forms: with no JavaScript every filter still works.
 */
export function ShowFilterBar({ base }: { base: ShowListBase }) {
  // The filter starts from the address, which a page restored from a cache may hold apart from what the server drew.
  const search = useSearchParams();
  const addressFilter = () => browserFilterOf(parseShowListQuery(paramsOf(search.entries()), base.span ?? undefined));
  const [filter, setFilter] = useState<BrowserFilter>(addressFilter);
  // Each form keeps its own fields while it is used; when the other form or a chip changes the filter, it is drawn again from the filter.
  const [keys, setKeys] = useState({ wide: 0, phone: 0 });
  // A link into the list while on it (Clear all, the site's Shows link) changes the address but keeps this bar:
  // when the address holds another filter than the bar, the bar takes the address's.
  const [seen, setSeen] = useState(search.toString());
  if (search.toString() !== seen) {
    setSeen(search.toString());
    const own = addressFilter();
    if (!sameFilter(own, filter)) {
      setFilter(own);
      setKeys((old) => ({ wide: old.wide + 1, phone: old.phone + 1 }));
    }
  }
  const query = withBrowserFilter(base.query, filter);
  const shown = shownIds(base.flags, filter);
  const data: ShowFilterData = { query, total: shown.size, years: yearCounts(base.flags, filter), span: base.span, bands: bandCounts(base.flags, filter) };

  function change(next: BrowserFilter, from: "wide" | "phone" | "outside") {
    setFilter(next);
    setKeys((old) => ({ wide: from === "wide" ? old.wide : old.wide + 1, phone: from === "phone" ? old.phone : old.phone + 1 }));
    window.history.replaceState(window.history.state, "", listHref(SHOWS_LIST, withBrowserFilter(base.query, next)));
  }

  useEffect(() => applyToPage(shownIds(base.flags, filter)), [base, filter]);

  const onClearAll = () => change(NO_BROWSER_FILTER, "outside");
  const active = showListChips(query).length;
  return (
    <div className="flex flex-col gap-3">
      <WideBar data={data} formKey={keys.wide} onForm={(form) => change(filterOfForm(form, base.span), "wide")} onClearAll={onClearAll} />
      <PhoneBar data={data} formKey={keys.phone} active={active} onForm={(form) => change(filterOfForm(form, base.span), "phone")} onClearAll={onClearAll} />
      <FilterChips query={query} filter={filter} onFilter={(next) => change(next, "outside")} onClearAll={onClearAll} />
    </div>
  );
}
