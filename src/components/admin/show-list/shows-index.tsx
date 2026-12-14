"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChipLinks, INDEX_LINK_CLASS, IndexRow, IndexTags, IndexTop, PUBLIC_OPTIONS, ShortLinks, useScrollToRow } from "@/components/admin/index/index-parts";
import { Pager } from "@/components/admin/list-controls";
import { SWITCH_FORM_ID } from "@/components/admin/place-editor/switch-form-id";
import { SwitchNamesForm } from "@/components/admin/place-editor/switch-names-form";
import { SearchForm } from "@/components/admin/search-form";
import { RecordLink, TextLink } from "@/components/admin/ui/components";
import { useListRead } from "@/components/admin/use-list-read";
import { INDEX_AT, indexParams, recordFromIndexHref } from "@/lib/admin-index";
import { BAND_GROUP_LABELS, BAND_GROUPS } from "@/lib/band-group";
import type { ShowListPaneData } from "@/lib/data/shows/list-pane";
import { SHOW_STATUS_OPTIONS } from "@/lib/data/wording/review";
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
const KEPT_FILTERS = ["place", "direct", "band", "work", "placeName", "group", "year"] as const;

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

/** The counts of a row: "2 sets, 14 segments". */
const countWords = (sets: number, segments: number) => `${sets} ${sets === 1 ? "set" : "sets"}, ${segments} ${segments === 1 ? "segment" : "segments"}`;

/**
 * The Shows index (HSA-502), at the full width: the deleted line, "+ New show", the filter bar
 * (search, Public, status, sort; the band chips and the year links), then one line per show and
 * the pager. Every choice, the page and the row last opened (`at`) are in the address, so "Back to
 * Shows" on a show opens the index as it was. It reads its page from `/api/admin/show-list`, a GET
 * that a newer read cancels; the old rows stay in view while the new ones load.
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

  return (
    <div className="flex flex-col gap-4">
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
      <ChipLinks
        label="Band"
        chips={[
          { key: "all", label: "All", href: withParam("group", null), current: query.group === undefined },
          ...BAND_GROUPS.map((group) => ({ key: group, label: BAND_GROUP_LABELS[group], href: withParam("group", group), current: query.group === group })),
        ]}
      />
      {list && list.years.length > 0 ? (
        <ShortLinks
          label="Year"
          links={[
            { key: "all", label: "All years", href: withParam("year", null), current: query.year === undefined },
            ...list.years.map((year) => ({ key: String(year), label: String(year), href: withParam("year", String(year)), current: query.year === year })),
          ]}
        />
      ) : null}
      {failed ? <p role="alert">The list did not load. Reload the page.</p> : null}
      {list === null ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          <FilterNote names={list.filters} direct={query.direct === "1"} />
          {switching && list.rows.length > 0 ? <SwitchNamesForm names={switching.names} current={switching.current} recent={switching.recent} /> : null}
          <p role="status">
            {list.total} {list.total === 1 ? "show" : "shows"}. Page {list.page} of {list.pageCount}.
          </p>
          {list.rows.length === 0 ? (
            <p>No shows match.</p>
          ) : (
            <ul className="flex flex-col border-t border-line">
              {list.rows.map((show) => (
                <IndexRow key={show.id} id={show.id} current={show.id === at} stripe={`${show.theme} band-stripe`}>
                  {switching ? (
                    <label className="flex min-h-11 items-center gap-2 text-small font-semibold">
                      <input type="checkbox" name="show" value={show.id} form={SWITCH_FORM_ID} className="size-6" />
                      Tick show {show.date}
                    </label>
                  ) : null}
                  <Link href={rowHref(show.id)} className={`${INDEX_LINK_CLASS} w-28 shrink-0`}>
                    {show.date}
                  </Link>
                  <span className="min-w-0 flex-[2_1_14rem]">{show.placeName ?? "No place"}</span>
                  <span className="min-w-0 flex-[1_1_10rem]">{show.band ?? "No band"}</span>
                  <span className="shrink-0 text-small text-muted">{countWords(show.setCount, show.segmentCount)}</span>
                  <IndexTags tags={show.tags} />
                </IndexRow>
              ))}
            </ul>
          )}
          <Pager page={list.page} pageCount={list.pageCount} href={pageHref} />
        </>
      )}
    </div>
  );
}
