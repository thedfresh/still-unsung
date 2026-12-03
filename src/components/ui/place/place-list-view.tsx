import type { PublicPlaceLink, PublicPlaceList, PublicPlaceRow } from "@/lib/data/public/place-types";
import { matchCountText } from "@/lib/data/wording";
import { PLACES_LIST } from "@/lib/places/place-list";
import type { PlaceListQuery } from "@/lib/validation/place-list";
import { ShowsCount } from "@/components/ui/list/count-link";
import { BY_NAME_OR_SHOWS, ListForm, SearchField, SortField } from "@/components/ui/list/list-form";
import { ListRow, ListView } from "@/components/ui/list/list-view";
import { RecordName } from "@/components/ui/list/record-name";
import { PlaceLine } from "./place-sections";

/** The search and the sort of the place list. */
export function PlaceListForm({ query }: { query: PlaceListQuery }) {
  return (
    <ListForm action={PLACES_LIST.path} label="Places" submit="Show places">
      <SearchField id="place-search" label="Search venues, towns and regions" value={query.q} />
      <SortField id="place-sort" value={query.sort} options={BY_NAME_OR_SHOWS} />
    </ListForm>
  );
}

/** One venue: the count of shows, then its town and its region. */
function Row({ row }: { row: PublicPlaceRow }) {
  const where = [row.town, row.region].filter((one) => one !== null);
  return (
    <ListRow name={<RecordName kind="Place" name={row.name} slug={row.slug} />}>
      <ShowsCount kind="Place" slug={row.slug} shows={row.shows} opens={`the list of shows at ${row.name} and inside it`} />
      {where.length > 0 && (
        <span>
          {where.map((one, i) => (
            <span key={one.name}>
              {i > 0 && ", "}
              <RecordName kind="Place" name={one.name} slug={one.slug} small />
            </span>
          ))}
        </span>
      )}
    </ListRow>
  );
}

/** The flat place list (A4.1): one row per venue, with its town, its region and its count of shows. */
export function PlaceListView({ query, list }: { query: PlaceListQuery; list: PublicPlaceList }) {
  return (
    <ListView
      count={matchCountText(list.total, "venue", "venues")}
      list={list}
      row={(row) => <Row row={row} />}
      address={PLACES_LIST}
      query={query}
      label="Pages of places"
    />
  );
}

/** The top of the place tree: the countries, each with its count. Every level below is a page of its own. */
export function PlaceBrowse({ roots }: { roots: PublicPlaceLink[] }) {
  if (roots.length === 0) return null;
  return (
    <section aria-labelledby="browse-places" className="flex flex-col gap-2">
      <h2 id="browse-places" className="text-lead font-semibold text-band-ink">
        Browse by place
      </h2>
      <p className="text-small text-body">Open a country, then its regions, towns and venues. Each level has a page and a count of shows.</p>
      <ul role="list" className="flex flex-col">
        {roots.map((root) => (
          <PlaceLine key={root.id} place={root} className="py-2" />
        ))}
      </ul>
    </section>
  );
}
