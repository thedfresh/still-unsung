import Link from "next/link";
import type { PublicPlaceLink, PublicPlaceList, PublicPlaceRow } from "@/lib/data/public/place-types";
import { placeListHref } from "@/lib/places/place-list";
import { kindText, showsText } from "@/lib/places/place-words";
import { publicHref } from "@/lib/record-links";
import type { PlaceListQuery } from "@/lib/validation/place-list";
import { Pager } from "../song/performances";
import { LINK, SMALL_LINK } from "../song/song-sections";

const CONTROL = "min-h-11 rounded-control border border-line bg-paper px-3 py-2 text-ink";
const FIELD = "flex flex-col gap-1 text-small font-medium text-ink";

const SORT_LABELS: Record<PlaceListQuery["sort"], string> = { name: "Name", shows: "Most shows" };

/** The search and the sort: a plain GET form, so every view is an address and works with no JavaScript. */
export function PlaceListForm({ query }: { query: PlaceListQuery }) {
  return (
    <form action="/places" method="get" role="search" aria-label="Places" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <div className={FIELD}>
        <label htmlFor="place-search">Search venues, towns and regions</label>
        <input id="place-search" type="search" name="q" defaultValue={query.q} maxLength={100} className={CONTROL} />
      </div>
      <div className={FIELD}>
        <label htmlFor="place-sort">Sort by</label>
        <select id="place-sort" name="sort" defaultValue={query.sort} className={CONTROL}>
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="min-h-11 rounded-control bg-gold-darker px-4 py-2 font-semibold text-paper hover:bg-ink">
        Show places
      </button>
    </form>
  );
}

/** A place name as a link to its page, or plain text when it has none yet. */
export function PlaceName({ name, slug, small = false }: { name: string; slug: string | null; small?: boolean }) {
  const href = publicHref("Place", slug);
  return href ? (
    <Link href={href} className={small ? SMALL_LINK : LINK}>
      {name}
    </Link>
  ) : (
    <span>{name}</span>
  );
}

/** A count of shows is a link to the list of those shows on the place's page (CONVENTIONS section 14). */
export function ShowsCount({ place }: { place: Pick<PublicPlaceLink, "name" | "slug" | "shows"> }) {
  const href = publicHref("Place", place.slug);
  if (place.shows === 0 || !href) return <span>{showsText(place.shows)}</span>;
  return (
    <Link href={`${href}#shows-section`} className={SMALL_LINK}>
      {showsText(place.shows)}
      <span className="sr-only">, open the list of shows at {place.name} and inside it</span>
    </Link>
  );
}

function Row({ row }: { row: PublicPlaceRow }) {
  const where = [row.town, row.region].filter((one) => one !== null);
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-2">
      <span className="font-medium text-ink">
        <PlaceName name={row.name} slug={row.slug} />
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-body">
        <ShowsCount place={row} />
        {where.length > 0 && (
          <span>
            {where.map((one, i) => (
              <span key={one.name}>
                {i > 0 && ", "}
                <PlaceName name={one.name} slug={one.slug} small />
              </span>
            ))}
          </span>
        )}
      </span>
    </li>
  );
}

/** The flat place list (A4.1): one row per venue, with its town, its region and its count of shows. */
export function PlaceListView({ query, list }: { query: PlaceListQuery; list: PublicPlaceList }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-body">
        {list.total === 0 ? "No venue matches." : `${list.total} ${list.total === 1 ? "venue" : "venues"}.`} The counts are provisional:
        some counting rules are still open.
      </p>
      {list.rows.length > 0 && (
        <ol role="list">
          {list.rows.map((row) => (
            <Row key={row.id} row={row} />
          ))}
        </ol>
      )}
      <Pager page={list.page} pages={list.pages} href={(page) => placeListHref({ ...query, page })} label="Pages of places" />
    </div>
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
          <li key={root.id} className="flex flex-wrap items-baseline gap-x-3 border-b border-line py-2">
            <span className="font-medium text-ink">
              <PlaceName name={root.name} slug={root.slug} />
            </span>
            <span className="text-small text-body">{kindText(root.kind)}</span>
            <span className="text-small text-body">
              <ShowsCount place={root} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
