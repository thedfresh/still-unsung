"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FilterChips, type FilterChip } from "@/components/admin/index/filter-chips";
import { IndexGrid, ProgressCell, ROW_ABOVE_CLASS, ROW_LINK_CLASS, type GridColumn, type GridRow } from "@/components/admin/index/index-grid";
import { IndexTags, IndexTop, PUBLIC_OPTIONS, useScrollToRow } from "@/components/admin/index/index-parts";
import { Pager } from "@/components/admin/list-controls";
import { SWITCH_FORM_ID } from "@/components/admin/place-editor/switch-form-id";
import { SwitchNamesForm } from "@/components/admin/place-editor/switch-names-form";
import { SearchForm } from "@/components/admin/search-form";
import { RecordLink, TextLink } from "@/components/admin/ui/components";
import { useListRead } from "@/components/admin/use-list-read";
import { INDEX_AT, indexParams, recordFromIndexHref } from "@/lib/admin-index";
import { BAND_GROUP_LABELS, BAND_GROUPS } from "@/lib/band-group";
import { groupThemeClass } from "@/lib/band-theme";
import type { ShowListPaneData } from "@/lib/data/shows/list-pane";
import type { ShowListRow } from "@/lib/data/shows/list";
import { segmentCountWords, SHOW_STATUS_OPTIONS } from "@/lib/data/wording/review";
import { parseId } from "@/lib/ids";
import { adminHref } from "@/lib/record-links";
import { DEFAULT_SHOW_SORT, showListParamsSchema } from "@/lib/validation/shows";

const INDEX = "/admin/shows";

const SORT_OPTIONS = [
  { value: "oldest", label: "Oldest first" },
  { value: "newest", label: "Newest first" },
  { value: "recent", label: "Recently changed" },
];

/** The filters that the search form sends again as they are: those that a count of shows links to, and the chips. */
const KEPT_FILTERS = ["place", "direct", "band", "work", "placeName", "group", "year", "wordsNotDone", "noSource"] as const;

/** The columns of the Shows index (HSA-530): one template for the header and every row. */
export const SHOW_COLUMNS: readonly GridColumn[] = [
  { key: "date", label: "Date", width: "110px" },
  { key: "time", label: "Time", width: "70px" },
  { key: "band", label: "Band", width: "130px" },
  { key: "place", label: "Place", width: "minmax(0px, 1fr)" },
  { key: "segments", label: "Segments", width: "90px", numeric: true },
  { key: "words", label: "Words sung, documented", width: "170px" },
  { key: "sources", label: "Sources", width: "80px", numeric: true },
];

/** The column of ticks, first, when the list holds the shows of one place: the switch-names bar (HSA-245). */
const TICK_COLUMN: GridColumn = { key: "tick", label: "Tick", width: "44px" };

/** The tint of each filter in force: the words-sung teal and the sources blue. */
const WORDS_TINT = "border-kind-words bg-kind-words-tint text-kind-words";
const SOURCES_TINT = "border-kind-sources bg-kind-sources-tint text-kind-sources";
/** The year in force: white, in the ink, like the raised year chip it replaces. */
const YEAR_TINT = "border-ink bg-paper text-ink shadow-lift";

/**
 * The years to offer: those the read returns, and the year in force even when no show of it is
 * left (another chip can empty it), so the chip never falls back to "All years" while it filters.
 */
export function yearChoices(years: readonly number[], chosen: number | undefined): number[] {
  if (chosen === undefined || years.includes(chosen)) return [...years];
  const newestFirst = years.length > 1 && years[0] > years[years.length - 1];
  return [...years, chosen].sort((a, b) => (newestFirst ? b - a : a - b));
}

/** Says what the list is filtered by. Each name links to its record. */
function FilterNote({ names, direct }: { names: ShowListPaneData["list"]["filters"]; direct: boolean }) {
  const parts = [
    names.place ? { key: "place", label: direct ? "Attached to the place" : "At the place or inside it", record: names.place, type: "Place" } : null,
    names.band ? { key: "band", label: "Billed as the band", record: names.band, type: "Band" } : null,
    names.work ? { key: "work", label: "With a segment of the work", record: names.work, type: "Work" } : null,
  ].filter((part) => part !== null);
  if (parts.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <p>
        {parts.map((part, index) => (
          <span key={part.key}>
            {index > 0 ? "; " : ""}
            {part.label}: <RecordLink href={adminHref(part.type, part.record.id)}>{part.record.name}</RecordLink>
          </span>
        ))}
        .
      </p>
      <TextLink href={INDEX}>Show all shows</TextLink>
    </div>
  );
}

/** The cells of one show's row, by column. */
function showCells(show: ShowListRow, href: string, switching: boolean): GridRow["cells"] {
  return {
    ...(switching
      ? {
          tick: (
            <label className={`${ROW_ABOVE_CLASS} flex min-h-11 items-center`}>
              <input type="checkbox" name="show" value={show.id} form={SWITCH_FORM_ID} className="size-6" />
              <span className="sr-only">Tick show {show.date}</span>
            </label>
          ),
        }
      : {}),
    date: (
      <Link href={href} className={`${ROW_LINK_CLASS} tabular-nums`}>
        {show.date}
      </Link>
    ),
    time: <span className="text-ground-muted">{show.time ?? "—"}</span>,
    band: (
      <span className="flex items-center gap-2 text-band-ink">
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-band-bar" />
        <span className="truncate">{show.band ?? "No band"}</span>
      </span>
    ),
    place: (
      // The name takes its width, up to 60% of the cell. The tags shrink into the rest, so no tag leaves the cell.
      <span className="flex min-w-0 items-center gap-2">
        <span data-part="place-name" className={`truncate ${show.tags.length > 0 ? "max-w-[60%] shrink-0" : "min-w-0"}`}>
          {show.placeName ?? "No place"}
        </span>
        {show.tags.length > 0 ? (
          <span data-part="place-tags" className={`${ROW_ABOVE_CLASS} flex min-w-0 overflow-hidden`}>
            <IndexTags tags={show.tags} fit />
          </span>
        ) : null}
      </span>
    ),
    segments: <span className={show.segmentCount === 0 ? "text-ground-muted" : ""}>{segmentCountWords(show.segmentCount)}</span>,
    words: <ProgressCell done={show.words.done} of={show.words.of} label={`Words documented, show ${show.date}`} />,
    sources: <span className="text-source">{show.citations}</span>,
  };
}

/**
 * The Shows index (HSA-502, HSA-530), at the full width: the title with the filter chips (year,
 * band, "Words not done", "No source") and the count; the deleted line, "+ New show" and the search
 * form; then one grid of shows and the pager. Every choice, the page and the row last opened (`at`)
 * are in the address, so "Back to Shows" on a show opens the index as it was. It reads its page
 * from `/api/admin/show-list`, a GET that a newer read cancels; the old rows stay while new ones load.
 */
export function ShowsIndex() {
  const params = useSearchParams();
  const query = showListParamsSchema.parse(Object.fromEntries(params));
  const own = indexParams(INDEX, params);
  own.delete(INDEX_AT);
  if (query.deleted !== undefined) own.set("deleted", String(query.deleted));
  const { data, failed } = useListRead<ShowListPaneData>(`/api/admin/show-list?${own}`);
  const at = parseId(params.get(INDEX_AT) ?? "");
  useScrollToRow(at, data !== null);

  /** The index with one param set (or removed), back on page 1. */
  const withParam = (name: string, value: string | null) => {
    const next = indexParams(INDEX, params);
    next.delete("page");
    if (value === null) next.delete(name);
    else next.set(name, value);
    const text = next.toString();
    return text ? `${INDEX}?${text}` : INDEX;
  };
  const kept = Object.fromEntries(KEPT_FILTERS.flatMap((name) => (params.get(name) ? [[name, params.get(name)!]] : [])));
  const rowHref = (id: number) => recordFromIndexHref(`${INDEX}/${id}`, INDEX, params);
  const pageHref = (page: number) => {
    const next = indexParams(INDEX, params);
    if (page > 1) next.set("page", String(page));
    else next.delete("page");
    return `${INDEX}?${next}`;
  };
  const switching = data?.switching ?? null;
  const list = data?.list ?? null;
  const toggle = (name: string, label: string, on: boolean, tint: string): FilterChip => ({ kind: "toggle", key: name, label, on, href: withParam(name, on ? null : "1"), tint });

  const chips: FilterChip[] = [
    {
      kind: "choice",
      key: "year",
      label: "Year",
      value: query.year === undefined ? "" : String(query.year),
      options: [{ value: "", label: "All years", href: withParam("year", null) }, ...yearChoices(list?.years ?? [], query.year).map((year) => ({ value: String(year), label: String(year), href: withParam("year", String(year)) }))],
      tint: YEAR_TINT,
      clearHref: withParam("year", null),
    },
    {
      kind: "choice",
      key: "group",
      label: "Band",
      value: query.group ?? "",
      options: [{ value: "", label: "Any band", href: withParam("group", null) }, ...BAND_GROUPS.map((group) => ({ value: group, label: BAND_GROUP_LABELS[group], href: withParam("group", group) }))],
      tint: query.group ? `${groupThemeClass(query.group)} border-band-border bg-band-bg text-band-ink` : "",
      clearHref: withParam("group", null),
      dashed: true,
    },
    toggle("wordsNotDone", "Words not done", query.wordsNotDone === "1", WORDS_TINT),
    toggle("noSource", "No source", query.noSource === "1", SOURCES_TINT),
  ];
  const order = (SORT_OPTIONS.find((option) => option.value === query.sort) ?? SORT_OPTIONS[0]).label.toLowerCase();
  const summary = list === null ? "" : `${list.total} ${list.total === 1 ? "show" : "shows"} · ${order}${list.pageCount > 1 ? ` · page ${list.page} of ${list.pageCount}` : ""}`;
  const columns = switching ? [TICK_COLUMN, ...SHOW_COLUMNS] : SHOW_COLUMNS;

  return (
    // The page draws no card around the index (the grid is the card), so the index is its own scroll.
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 pt-4 pb-5 split:overflow-y-auto">
      <FilterChips title="Shows" chips={chips} summary={summary} />
      <IndexTop deleted={data?.deleted} newHref={`${INDEX}?new=1`} newLabel="+ New show">
        <SearchForm
          action={INDEX}
          label="Search by date (1980, 1980-11 or 1980-11-14) or by place name"
          q={query.q}
          sort={query.sort}
          defaultSort={DEFAULT_SHOW_SORT}
          sortOptions={SORT_OPTIONS}
          hidden={kept}
          choices={[
            { name: "notPublic", label: "Public", value: query.notPublic ?? "", options: PUBLIC_OPTIONS },
            { name: "status", label: "Status", value: query.status ?? "", options: [{ value: "", label: "Any status" }, ...SHOW_STATUS_OPTIONS] },
          ]}
        />
      </IndexTop>
      {failed ? <p role="alert">The list did not load. Reload the page.</p> : null}
      {list === null ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          <FilterNote names={list.filters} direct={query.direct === "1"} />
          {switching && list.rows.length > 0 ? <SwitchNamesForm names={switching.names} current={switching.current} recent={switching.recent} /> : null}
          {list.rows.length === 0 ? (
            <p>No shows match.</p>
          ) : (
            <IndexGrid
              label="Shows"
              columns={columns}
              current={at}
              rows={list.rows.map((show) => ({ id: show.id, theme: show.theme, cells: showCells(show, rowHref(show.id), switching !== null) }))}
            />
          )}
          <Pager page={list.page} pageCount={list.pageCount} href={pageHref} />
        </>
      )}
    </div>
  );
}
