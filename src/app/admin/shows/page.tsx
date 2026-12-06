import { Suspense } from "react";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { listHref, Pager } from "@/components/admin/list-controls";
import { SearchForm } from "@/components/admin/search-form";
import { SWITCH_FORM_ID } from "@/components/admin/place-editor/switch-form-id";
import { SwitchNamesForm } from "@/components/admin/place-editor/switch-names-form";
import { placeNameChoices } from "@/lib/data/places/switch-name";
import { NewShowForm } from "@/components/admin/show-editor/new-show-form";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { ButtonLink, Message, RecordLink, TextLink } from "@/components/admin/ui/components";
import { deletedShowLine } from "@/lib/data/shows/delete-show";
import { ROW_CLASS } from "@/components/admin/ui/styles";
import { listShows, type ShowListFilterNames } from "@/lib/data/shows/list";
import { adminHref, type ShowsFilter } from "@/lib/record-links";
import { showListParamsSchema } from "@/lib/validation/shows";
import { SHOW_STATUS_OPTIONS } from "@/lib/data/wording/review";

export const metadata = { title: "Shows" };

const SORT_OPTIONS = [
  { value: "newest", label: "Date, newest first" },
  { value: "oldest", label: "Date, oldest first" },
];

/** The public-mark filter's choices (HSA-404): every show, or only those the public may not see. */
const PUBLIC_OPTIONS = [
  { value: "", label: "Public and not public" },
  { value: "1", label: "Not public only" },
];

/** The status filter's choices (HSA-404): any status, or one value of the show status list. */
const STATUS_OPTIONS = [{ value: "", label: "Any status" }, ...SHOW_STATUS_OPTIONS];

/** The choices of the form as query values: the form keeps them itself; the pager sends them on. */
function choiceValues(filter: ShowsFilter): Record<string, string> {
  return {
    ...(filter.notPublic ? { notPublic: "1" } : {}),
    ...(filter.status !== undefined ? { status: filter.status } : {}),
  };
}

/** The record filters of the page as query values, for the search form and the pager. */
function filterValues(filter: ShowsFilter): Record<string, string> {
  return {
    ...(filter.place !== undefined ? { place: String(filter.place) } : {}),
    ...(filter.place !== undefined && filter.direct ? { direct: "1" } : {}),
    ...(filter.band !== undefined ? { band: String(filter.band) } : {}),
    ...(filter.work !== undefined ? { work: String(filter.work) } : {}),
    ...(filter.placeName !== undefined ? { placeName: String(filter.placeName) } : {}),
  };
}

/**
 * The line after a show's delete (HSA-393): what went, with an Undo link to the change in the
 * changes. After an undo it says the show is back.
 */
async function DeletedLine({ changesetId }: { changesetId: number }) {
  const line = await deletedShowLine(changesetId);
  if (!line) return null;
  const name = `${line.name.charAt(0).toUpperCase()}${line.name.slice(1)}`;
  if (line.undone) {
    return (
      <Message tone="info">
        <p>
          {name} is back: change <TextLink href={`/admin/changes#change-${line.changesetId}`}>{line.changesetId}</TextLink> was undone.
        </p>
      </Message>
    );
  }
  return (
    <Message tone="success">
      <p>
        Deleted {line.name}
        {line.goes.length > 0 ? `, with ${line.goes.join(", ")}` : ""}. It is change <TextLink href={`/admin/changes#change-${line.changesetId}`}>{line.changesetId}</TextLink> in the changes.{" "}
        <TextLink href={`/admin/changes/${line.changesetId}/undo`} aria-label={`Undo the delete of ${line.name}`}>
          Undo
        </TextLink>
      </p>
    </Message>
  );
}

/** Says what the list is filtered by. Each name links to its record. */
function FilterNote({ names, direct }: { names: ShowListFilterNames; direct: boolean }) {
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

async function Shows({ searchParams }: { searchParams: PageProps<"/admin/shows">["searchParams"] }) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const query = showListParamsSchema.parse(await searchParams);
  const filter: ShowsFilter = {
    place: query.place,
    direct: query.direct === "1",
    band: query.band,
    work: query.work,
    placeName: query.placeName,
    notPublic: query.notPublic === "1",
    status: query.status,
  };
  // A list of the shows attached to one place offers to switch ticked shows to another of its names (HSA-245).
  const switching = filter.place !== undefined && filter.direct === true;
  const [list, recent, names] = await Promise.all([
    listShows(query.q, query.page, undefined, query.sort, filter),
    recentEvidence(user.id),
    switching ? placeNameChoices(filter.place as number) : Promise.resolve([]),
  ]);
  const extra = filterValues(filter);
  // The pager keeps the record filters and the form's choices.
  const pageHref = (page: number) => listHref("/admin/shows", { ...query, page }, "newest", "", { ...extra, ...choiceValues(filter) });
  return (
    <AdminShell title="Shows">
      {query.deleted !== undefined ? <DeletedLine changesetId={query.deleted} /> : null}
      <NewShowForm recent={recent} />
      <SearchForm
        action="/admin/shows"
        label="Search by date (1980, 1980-11 or 1980-11-14) or by place name"
        q={query.q}
        sort={query.sort}
        defaultSort="newest"
        sortOptions={SORT_OPTIONS}
        hidden={extra}
        choices={[
          { name: "notPublic", label: "Public mark", value: query.notPublic ?? "", options: PUBLIC_OPTIONS },
          { name: "status", label: "Status", value: query.status ?? "", options: STATUS_OPTIONS },
        ]}
      />
      <FilterNote names={list.filters} direct={filter.direct === true} />
      {switching && list.rows.length > 0 ? <SwitchNamesForm names={names} current={filter.placeName ?? null} recent={recent} /> : null}
      <p role="status">
        {list.total} {list.total === 1 ? "show" : "shows"}. Page {list.page} of {list.pageCount}.
      </p>
      {list.rows.length === 0 ? (
        <p>No shows match.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.rows.map((show) => (
            <li key={show.id} className={ROW_CLASS}>
              {switching ? (
                <label className="flex items-center gap-2 text-small font-semibold">
                  <input type="checkbox" name="show" value={show.id} form={SWITCH_FORM_ID} className="size-6" />
                  Tick show {show.date}
                </label>
              ) : null}
              <TextLink href={`/admin/shows/${show.id}`}>
                {show.date}
                {show.placeName ? `, ${show.placeName}` : ""}
              </TextLink>
              <p>
                {show.band && show.bandId !== null ? (
                  <RecordLink href={adminHref("Band", show.bandId)} aria-label={`Band ${show.band}`}>
                    {show.band}
                  </RecordLink>
                ) : null}
                {show.band ? ", " : ""}
                {show.showType}. {show.setCount} {show.setCount === 1 ? "set" : "sets"},{" "}
                {show.segmentCount} {show.segmentCount === 1 ? "segment" : "segments"}.
              </p>
              <p className="flex flex-wrap gap-2">
                <ButtonLink href={`/admin/shows/${show.id}`} aria-label={`Edit show ${show.date}`}>
                  Edit
                </ButtonLink>
                {show.placeId !== null ? (
                  <ButtonLink href={adminHref("Place", show.placeId) ?? "/admin/places"} variant="quiet" aria-label={`Place of show ${show.date}`}>
                    Place
                  </ButtonLink>
                ) : null}
                {show.publicHref ? (
                  <ButtonLink href={show.publicHref} variant="quiet" aria-label={`Public page of show ${show.date}`}>
                    Public page
                  </ButtonLink>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Pager href={pageHref} page={list.page} pageCount={list.pageCount} />
    </AdminShell>
  );
}

export default function ShowsPage({ searchParams }: PageProps<"/admin/shows">) {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <Shows searchParams={searchParams} />
    </Suspense>
  );
}
