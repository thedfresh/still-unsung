import type { PublicPlaceLink, PublicPlaceList } from "@/lib/data/public/place-types";
import { PLACE_LIST_WORDS } from "@/lib/data/wording";
import { NAME_KEY, nameRanks, type InstantRow, type InstantColumn } from "@/lib/lists/instant";
import { compareNames } from "@/lib/order/names";
import { PLACES_LIST } from "@/lib/places/place-list";
import { publicHref } from "@/lib/record-links";
import { InstantTable } from "@/components/ui/list/instant-table";
import { PlaceLine } from "./place-sections";

const COLUMNS: InstantColumn[] = [
  { key: "name", label: PLACE_LIST_WORDS.colPlace, firstDir: "asc", className: "min-w-36 sm:min-w-48" },
  { key: "town", label: PLACE_LIST_WORDS.colTown, firstDir: "asc" },
  { key: "shows", label: PLACE_LIST_WORDS.colShows, firstDir: "desc", align: "end" },
];

/** The place list's rows for the instant table: the venue, its town and region, and its count of shows. */
function placeRows(list: PublicPlaceList): InstantRow[] {
  const ranks = nameRanks(list.rows, (row) => row.name, compareNames);
  const where = (row: PublicPlaceList["rows"][number]) => [row.town, row.region].filter((one) => one !== null);
  const located = list.rows.filter((row) => where(row).length > 0);
  const townRanks = nameRanks(located, (row) => where(row).map((one) => one.name).join(", "), compareNames);
  return list.rows.map((row) => ({
    key: String(row.id),
    names: [row.name, ...row.otherNames, ...where(row).map((one) => one.name)],
    cells: {
      name: [{ text: row.name, href: publicHref("Place", row.slug) ?? undefined }],
      town: where(row).map((one) => ({ text: one.name, href: publicHref("Place", one.slug) ?? undefined })),
      shows: row.shows,
    },
    values: { [NAME_KEY]: ranks.get(row) ?? 0, town: townRanks.get(row) ?? null, shows: row.shows },
  }));
}

/** The place list (A4.1, HSA-443): one table of every venue, with its town, its region and its count of shows. The search and the sort run in the browser. */
export function PlaceListView({ list }: { list: PublicPlaceList }) {
  return (
    <InstantTable
      path={PLACES_LIST.path}
      caption={PLACE_LIST_WORDS.caption}
      searchLabel={PLACE_LIST_WORDS.search}
      columns={COLUMNS}
      rows={placeRows(list)}
      defaults={{ sort: "shows", dir: "desc" }}
      noun={["venue", "venues"]}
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
