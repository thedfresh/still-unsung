"use client";

import { AdminLink } from "@/components/admin/ui/admin-link";
import { useMemo } from "react";
import { FilterChips, type FilterChip } from "@/components/admin/index/filter-chips";
import { bandGroupChip, changedChip, publicChip, useIndexAddress, useShownRows } from "@/components/admin/index/index-address";
import { GridScroll, IndexGrid, ProgressCell, ROW_ABOVE_CLASS, ROW_LINK_CLASS, type GridColumn, type GridRow } from "@/components/admin/index/index-grid";
import { FACTS_TINT, GridSearch, IndexTags, IndexTop, useScrollToRow } from "@/components/admin/index/index-parts";
import { SWITCH_FORM_ID } from "@/components/admin/place-editor/switch-form-id";
import { SwitchNamesForm } from "@/components/admin/place-editor/switch-names-form";
import { RecordLink, TextLink } from "@/components/admin/ui/components";
import { useListRead } from "@/components/admin/use-list-read";
import { parseBandGroup } from "@/lib/band-group";
import type { ShowListPaneData } from "@/lib/data/shows/list-pane";
import type { ShowListRow } from "@/lib/data/shows/list";
import { shownCountText } from "@/lib/data/wording/lists";
import { segmentCountWords, SHOW_STATUS_OPTIONS } from "@/lib/data/wording/review";
import { adminHref } from "@/lib/record-links";
import { SHOW_GRID } from "@/lib/shows/index-grid";
import { showListParamsSchema } from "@/lib/validation/shows";

const INDEX = "/admin/shows";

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

/** Every column sorts the grid (HSA-548); the tick column does not. */
const SORT_KEYS = SHOW_COLUMNS.map((column) => column.key);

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
      <AdminLink href={href} className={`${ROW_LINK_CLASS} tabular-nums`}>
        {show.date}
      </AdminLink>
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
 * The Shows index (HSA-502, HSA-530, HSA-548), at the full width: the title with the filter chips
 * (year, band, "Words not done", "No source", public, status, "Recently changed") and the count; the
 * deleted line, "+ New show" and the search box; then one grid of every show. It reads every show
 * once from `/api/admin/show-list`; the search, the chips and the column headings filter and sort
 * the grid in the browser. The address keeps them (`useIndexAddress`), with the row last opened
 * (`at`), so "Back to Shows" on a show opens the index as it was.
 */
export function ShowsIndex() {
  const address = useIndexAddress(INDEX, SHOW_GRID);
  const { params, at, state, withParam, rowHref, toggle } = address;
  const query = showListParamsSchema.parse(Object.fromEntries(params));
  const own = address.readParams;
  if (query.deleted !== undefined) own.set("deleted", String(query.deleted));
  const { data, failed } = useListRead<ShowListPaneData>(`/api/admin/show-list?${own}`);
  const switching = data?.switching ?? null;
  const list = data?.list ?? null;
  const shown = useShownRows(list?.rows ?? null, state, SHOW_GRID);
  useScrollToRow(at, shown !== null);
  // The years to offer: those of the shows that the search and the other chips keep.
  const { year: chosenYear, ...otherChips } = state.chips;
  const yearRows = useShownRows(list?.rows ?? null, { ...state, chips: otherChips }, SHOW_GRID);
  const years = useMemo(() => [...new Set((yearRows ?? []).flatMap((row) => row.grid.years))].sort((a, b) => a - b), [yearRows]);
  const year = chosenYear === undefined ? undefined : Number(chosenYear);
  const group = parseBandGroup(state.chips.group ?? "") ?? undefined;
  const changedFirst = state.sort === "changed";

  const chips: FilterChip[] = [
    {
      kind: "choice",
      key: "year",
      label: "Year",
      value: year === undefined ? "" : String(year),
      options: [{ value: "", label: "All years", href: withParam("year", null) }, ...yearChoices(years, year).map((one) => ({ value: String(one), label: String(one), href: withParam("year", String(one)) }))],
      tint: YEAR_TINT,
      clearHref: withParam("year", null),
    },
    bandGroupChip(address, group, "Band", "Any band"),
    toggle("wordsNotDone", "Words not done", state.chips.wordsNotDone === "1", WORDS_TINT),
    toggle("noSource", "No source", state.chips.noSource === "1", SOURCES_TINT),
    publicChip(address),
    {
      kind: "choice",
      key: "status",
      label: "Status",
      value: state.chips.status ?? "",
      options: [{ value: "", label: "Any status", href: withParam("status", null) }, ...SHOW_STATUS_OPTIONS.map((option) => ({ ...option, href: withParam("status", option.value) }))],
      tint: FACTS_TINT,
      clearHref: withParam("status", null),
      dashed: true,
    },
    changedChip(address, INDEX, SHOW_GRID, changedFirst),
  ];
  const summary = list === null || shown === null ? "" : shownCountText(shown.length, list.rows.length, "show", "shows");
  const columns = switching ? [TICK_COLUMN, ...SHOW_COLUMNS] : SHOW_COLUMNS;

  return (
    // The page draws no card around the index (the grid is the card). At 900 px and wider the page
    // stays still and the grid scrolls in its card (`GridScroll`).
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 pt-4 pb-5 split:overflow-hidden">
      <FilterChips title="Shows" chips={chips} summary={summary} navigate={address.navigate} />
      <IndexTop deleted={data?.deleted} newHref={`${INDEX}?new=1`} newLabel="+ New show">
        <GridSearch label="Search by date (1980, 1980-11 or 1980-11-14) or by place name" value={state.q} onChange={(q) => address.update({ q })} />
      </IndexTop>
      {failed ? <p role="alert">The list did not load. Reload the page.</p> : null}
      {list === null || shown === null ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          <FilterNote names={list.filters} direct={query.direct === "1"} />
          {switching && list.rows.length > 0 ? <SwitchNamesForm names={switching.names} current={switching.current} recent={switching.recent} /> : null}
          {shown.length === 0 ? (
            <p>No shows match.</p>
          ) : (
            <GridScroll>
              <IndexGrid
                label="Shows"
                columns={columns}
                current={at}
                sort={{ key: state.sort, dir: state.dir, keys: SORT_KEYS, onSort: address.sortBy }}
                rows={shown.map((show) => ({ id: show.id, theme: show.theme, cells: showCells(show, rowHref(show.id), switching !== null) }))}
              />
            </GridScroll>
          )}
        </>
      )}
    </div>
  );
}
