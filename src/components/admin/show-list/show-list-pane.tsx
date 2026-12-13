"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { DeletedLine } from "@/components/admin/deleted-line";
import { listHref, Pager } from "@/components/admin/list-controls";
import { SWITCH_FORM_ID } from "@/components/admin/place-editor/switch-form-id";
import { SwitchNamesForm } from "@/components/admin/place-editor/switch-names-form";
import { SAVE_BAR_ROOM } from "@/components/admin/save-bar";
import { SearchForm } from "@/components/admin/search-form";
import { ButtonLink, RecordLink, TextLink } from "@/components/admin/ui/components";
import { ROW_CLASS } from "@/components/admin/ui/styles";
import { useListRead } from "@/components/admin/use-list-read";
import type { ShowListPaneData } from "@/lib/data/shows/list-pane";
import { SHOW_STATUS_OPTIONS } from "@/lib/data/wording/review";
import { parseId } from "@/lib/ids";
import { adminHref, type ShowsFilter } from "@/lib/record-links";
import { showListParamsSchema } from "@/lib/validation/shows";

const SORT_OPTIONS = [
  { value: "newest", label: "Date, newest first" },
  { value: "oldest", label: "Date, oldest first" },
];

/** The public-mark filter's choices (HSA-404): every show, or only those the public may not see. */
const PUBLIC_OPTIONS = [
  { value: "", label: "Public and not public" },
  { value: "1", label: "Not public only" },
];

/** The params that belong to the list. Every other param of the address is the record page's own. */
const LIST_PARAMS = Object.keys(showListParamsSchema.shape);

/** The choices of the form as query values: the form keeps them itself; the pager and the rows send them on. */
function choiceValues(filter: ShowsFilter): Record<string, string> {
  return {
    ...(filter.notPublic ? { notPublic: "1" } : {}),
    ...(filter.status !== undefined ? { status: filter.status } : {}),
  };
}

/** The record filters of the address as query values, for the search form, the rows and the pager. */
function filterValues(filter: ShowsFilter): Record<string, string> {
  return {
    ...(filter.place !== undefined ? { place: String(filter.place) } : {}),
    ...(filter.place !== undefined && filter.direct ? { direct: "1" } : {}),
    ...(filter.band !== undefined ? { band: String(filter.band) } : {}),
    ...(filter.work !== undefined ? { work: String(filter.work) } : {}),
    ...(filter.placeName !== undefined ? { placeName: String(filter.placeName) } : {}),
  };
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
    <div className="flex flex-col gap-1">
      <p>
        {parts.map((part, index) => (
          <span key={part.key}>
            {index > 0 ? "; " : ""}
            {part.label}: <RecordLink href={adminHref(part.type, part.record.id)}>{part.record.name}</RecordLink>
          </span>
        ))}
        .
      </p>
      <TextLink href="/admin/shows">Show all shows</TextLink>
    </div>
  );
}

/**
 * The list pane of the shows (HSA-439): the deleted line, "+ New show", the search with its sort
 * and filters, the filter note, the switch-names bar, the rows and the pager. It lives in the
 * shows layout, so it stays while the user picks one show after another. It reads the filters from
 * the address and reads the page from `/api/admin/show-list`, a GET that a newer read cancels. A
 * tap on a row opens the show in the record pane; the show's header has the place and public page.
 * The old rows stay in view while the new ones load.
 */
export function ShowListPane() {
  const pathname = usePathname();
  const params = useSearchParams();
  const query = showListParamsSchema.parse(Object.fromEntries(params));
  const filter: ShowsFilter = {
    place: query.place,
    direct: query.direct === "1",
    band: query.band,
    work: query.work,
    placeName: query.placeName,
    notPublic: query.notPublic === "1",
    status: query.status,
  };
  const carry = Object.fromEntries([...params].filter(([name]) => !LIST_PARAMS.includes(name)));
  const search = new URLSearchParams(Object.fromEntries([...params].filter(([name]) => LIST_PARAMS.includes(name)))).toString();
  const { data, failed } = useListRead<ShowListPaneData>(`/api/admin/show-list?${search}`);

  const extra = filterValues(filter);
  const choices = choiceValues(filter);
  const currentId = parseId(pathname.slice("/admin/shows/".length));
  const rowHref = (id: number) => listHref(`/admin/shows/${id}`, { q: query.q, sort: query.sort, page: query.page }, "newest", "", { ...extra, ...choices });
  const switching = data?.switching ?? null;
  const list = data?.list ?? null;

  return (
    <div className={`flex flex-col gap-3 p-4 ${currentId ? SAVE_BAR_ROOM : ""}`}>
      {data?.deleted ? <DeletedLine {...data.deleted} /> : null}
      <ButtonLink href="/admin/shows?new=1" variant="primary" className="self-start">
        + New show
      </ButtonLink>
      <SearchForm
        action={pathname}
        storeAs="/admin/shows"
        label="Search by date (1980, 1980-11 or 1980-11-14) or by place name"
        q={query.q}
        sort={query.sort}
        defaultSort="newest"
        sortOptions={SORT_OPTIONS}
        hidden={extra}
        carry={carry}
        choices={[
          { name: "notPublic", label: "Public mark", value: query.notPublic ?? "", options: PUBLIC_OPTIONS },
          { name: "status", label: "Status", value: query.status ?? "", options: [{ value: "", label: "Any status" }, ...SHOW_STATUS_OPTIONS] },
        ]}
      />
      {failed ? <p role="alert">The list did not load. Reload the page.</p> : null}
      {list === null ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          <FilterNote names={list.filters} direct={filter.direct === true} />
          {switching && list.rows.length > 0 ? <SwitchNamesForm names={switching.names} current={switching.current} recent={switching.recent} /> : null}
          <p role="status">
            {list.total} {list.total === 1 ? "show" : "shows"}. Page {list.page} of {list.pageCount}.
          </p>
          {list.rows.length === 0 ? (
            <p>No shows match.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {list.rows.map((show) => (
                <li key={show.id} className={`${ROW_CLASS} ${show.id === currentId ? "outline outline-2 outline-ink" : ""}`}>
                  {switching ? (
                    <label className="flex min-h-11 items-center gap-2 text-small font-semibold">
                      <input type="checkbox" name="show" value={show.id} form={SWITCH_FORM_ID} className="size-6" />
                      Tick show {show.date}
                    </label>
                  ) : null}
                  <Link
                    href={rowHref(show.id)}
                    aria-current={show.id === currentId ? "page" : undefined}
                    className="inline-flex min-h-11 items-center font-semibold text-gold-darker underline underline-offset-2 hover:text-ink"
                  >
                    {show.date}
                    {show.placeName ? `, ${show.placeName}` : ""}
                  </Link>
                  <p className="text-small">
                    {show.band ? `${show.band}, ` : ""}
                    {show.showType}. {show.setCount} {show.setCount === 1 ? "set" : "sets"}, {show.segmentCount} {show.segmentCount === 1 ? "segment" : "segments"}.
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Pager page={list.page} pageCount={list.pageCount} href={(page) => listHref(pathname, { q: query.q, sort: query.sort, page }, "newest", "", { ...extra, ...choices, ...carry })} />
        </>
      )}
    </div>
  );
}
