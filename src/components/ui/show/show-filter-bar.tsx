"use client";

import Link from "next/link";
import { useEffect, useRef, type FormEvent, type ReactNode, type RefObject } from "react";
import { listHref } from "@/lib/lists/address";
import { BUTTON, LINK } from "@/components/ui/styles";
import { useLiveForm } from "@/components/ui/list/live-form";
import { bandButtonWords, changedSwitches, moreButtonWords, showCountWords, showListChips, SHOWS_LIST, yearRange, yearsButtonWords } from "@/lib/shows/show-list";
import { parseShowListQuery, type ShowListQuery, type YearSpan } from "@/lib/validation/show-list";
import { BandPanel, MorePanel, YearsPanel, type ShowFilterData } from "./show-filter-panels";

export type { ShowFilterData } from "./show-filter-panels";

/**
 * The address of the form's fields (HSA-584): the form's values read as the address would read
 * them (`parseShowListQuery`), then written back in the one order (`listHref`), page 1.
 */
export function filterHref(data: FormData, span: YearSpan | null): string {
  const params: Record<string, string[]> = {};
  for (const [name, value] of data) if (typeof value === "string") (params[name] ??= []).push(value);
  return listHref(SHOWS_LIST, { ...parseShowListQuery(params, span ?? undefined), page: 1 });
}

/** The hidden fields that keep the filters this form has no control for: those that only a link sets. */
function KeptFields({ query }: { query: ShowListQuery }) {
  const kept: [string, string][] = [];
  if (query.date && !yearRange(query.date)) kept.push(["date", query.date]);
  for (const key of ["song", "who", "place", "on"] as const) if (query[key]) kept.push([key, query[key]]);
  if (query.all) kept.push(["all", "1"]);
  return kept.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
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

/** Sets the year boxes of a form and applies it. */
function pickYears(form: HTMLFormElement | null, from: number, to: number, apply: (form: HTMLFormElement) => void) {
  if (!form) return;
  for (const [name, year] of [["from", from], ["to", to]] as const) {
    const box = form.elements.namedItem(name);
    if (box instanceof HTMLInputElement) box.value = String(year);
  }
  apply(form);
}

/** The shared form: a GET form that applies each change at once with JavaScript. */
function useFilterForm(data: ShowFilterData) {
  const form = useRef<HTMLFormElement>(null);
  const live = useLiveForm((fields) => filterHref(fields, data.span));
  usePanels(form);
  const onPick = (from: number, to: number) => pickYears(form.current, from, to, live.apply);
  return { form, live, onPick };
}

const FORM_PROPS = { action: "/shows", method: "get", role: "search", "aria-label": "Filter the shows" } as const;

/** The bar at 768 px and wider: Years, Band and More filters, each a panel over the list, and the count. */
function WideBar({ data }: { data: ShowFilterData }) {
  const { form, live, onPick } = useFilterForm(data);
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
    <form key={live.key} ref={form} {...FORM_PROPS} aria-busy={live.pending || undefined} onChange={live.onChange} onSubmit={live.onSubmit} className="hidden items-center gap-2 md:flex">
      <KeptFields query={query} />
      {panel(yearsButtonWords(query), yearRange(query.date) !== null, <YearsPanel data={data} id="bar" onPick={onPick} />, true)}
      {panel(bandButtonWords(query), query.band.length > 0, <BandPanel data={data} id="bar" />)}
      {panel(moreButtonWords(query), changedSwitches(query) > 0, <MorePanel data={data} id="bar" />)}
      <Count total={data.total} />
    </form>
  );
}

/** The phone's bar: one "Filters (n)" button that opens a bottom sheet with every control, closed by "Show N shows". */
function PhoneBar({ data, active }: { data: ShowFilterData; active: number }) {
  const { form, live, onPick } = useFilterForm(data);
  const sheet = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (sheet.current) sheet.current.open = false;
  };
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    live.onSubmit(event);
    close();
  }
  const section = (title: string, body: ReactNode) => (
    <section className="flex flex-col gap-2 border-t border-line pt-3">
      <h2 className="text-small font-semibold text-muted">{title}</h2>
      {body}
    </section>
  );
  return (
    <form key={live.key} ref={form} {...FORM_PROPS} aria-busy={live.pending || undefined} onChange={live.onChange} onSubmit={onSubmit} className="flex items-center gap-3 md:hidden">
      <KeptFields query={data.query} />
      <details data-panel ref={sheet}>
        <summary className={`${SUMMARY} ${active > 0 ? SUMMARY_ACTIVE : ""}`}>{active > 0 ? `Filters (${active})` : "Filters"}</summary>
        <div className="fixed inset-0 z-40 bg-ink/30" aria-hidden="true" onClick={close} />
        <div className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col gap-3 overflow-y-auto rounded-t-card border-t border-line bg-paper p-4 shadow-soft">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-ink">Filters</h2>
            <Link href="/shows" scroll={false} className={`${LINK} inline-flex min-h-11 items-center text-small`}>
              Clear all
            </Link>
          </div>
          {section("Years", <YearsPanel data={data} id="sheet" onPick={onPick} />)}
          {section("Band", <BandPanel data={data} id="sheet" />)}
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

/** The chips of the active filters, each removable, and "Clear all". */
export function FilterChips({ query }: { query: ShowListQuery }) {
  const chips = showListChips(query);
  if (chips.length === 0) return null;
  return (
    <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <li key={chip.key}>
          <Link href={chip.href} scroll={false} aria-label={`Remove ${chip.label}`} className="inline-flex min-h-9 items-center gap-1 rounded-pill border border-ink bg-band-bg px-3 text-small text-ink hover:bg-paper">
            {chip.label} <span aria-hidden="true">×</span>
          </Link>
        </li>
      ))}
      <li>
        <Link href="/shows" scroll={false} className={`${LINK} inline-flex min-h-9 items-center text-small`}>
          Clear all
        </Link>
      </li>
    </ul>
  );
}

/**
 * The shows page's filter bar (HSA-584): one row of Years, Band and More filters at 768 px and
 * wider, one "Filters (n)" button with a bottom sheet on a phone, and the chips under it. Both are
 * GET forms: every filter is in the address and works with no JavaScript. With JavaScript, each
 * change applies at once.
 */
export function ShowFilterBar({ data }: { data: ShowFilterData }) {
  const active = showListChips(data.query).length;
  return (
    <div className="flex flex-col gap-3">
      <WideBar data={data} />
      <PhoneBar data={data} active={active} />
      <FilterChips query={data.query} />
    </div>
  );
}
