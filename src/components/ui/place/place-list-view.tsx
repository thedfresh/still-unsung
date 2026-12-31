import type { PublicPlaceList } from "@/lib/data/public/place-types";
import { PLACE_LIST_WORDS } from "@/lib/data/wording";
import { NAME_KEY, nameRanks, type InstantColumn, type InstantPhonePart, type InstantRow } from "@/lib/lists/instant";
import { compareNames } from "@/lib/order/names";
import { PLACES_LIST } from "@/lib/places/place-list";
import { publicHref } from "@/lib/record-links";
import { island } from "@/components/ui/island";
import { InstantTable } from "@/components/ui/list/instant-table";
import { showCell } from "@/components/ui/list/show-cell";
import { LIST_ROW_TYPE } from "@/components/ui/styles";

/** The list: an island on the plain public server (HSA-610), so it filters and sorts in the page. */
const PlaceTable = island("instant-table", InstantTable);

const COLUMNS: InstantColumn[] = [
  { key: "name", label: PLACE_LIST_WORDS.colPlace, firstDir: "asc", className: `sm:min-w-48 ${LIST_ROW_TYPE}`, phone: "name" },
  { key: "town", label: PLACE_LIST_WORDS.colTown, firstDir: "asc", phone: "hidden" },
  { key: "shows", label: PLACE_LIST_WORDS.colShows, firstDir: "desc", align: "end", className: LIST_ROW_TYPE, phone: "count" },
  { key: "first", label: PLACE_LIST_WORDS.colFirst, firstDir: "asc", className: "whitespace-nowrap", phone: "hidden" },
  { key: "last", label: PLACE_LIST_WORDS.colLast, firstDir: "desc", className: "whitespace-nowrap", phone: "hidden" },
];

type Row = PublicPlaceList["rows"][number];

/** A venue's town and region, as linked pieces. */
const whereOf = (row: Row) => [row.town, row.region].filter((one) => one !== null).map((one) => ({ text: one.name, href: publicHref("Place", one.slug) ?? undefined }));

/** A venue's second line on a phone (as drawn): its town and region. */
function phoneLine(row: Row): InstantPhonePart[] {
  return whereOf(row).flatMap((part, i): InstantPhonePart[] => [...(i > 0 ? [{ text: ", ", sep: true }] : []), part]);
}

/** The place list's rows for the instant table: the venue, its town and region, its count of shows and its first and last show. */
function placeRows(list: PublicPlaceList): InstantRow[] {
  const ranks = nameRanks(list.rows, (row) => row.name, compareNames);
  const located = list.rows.filter((row) => whereOf(row).length > 0);
  const townRanks = nameRanks(located, (row) => whereOf(row).map((one) => one.text).join(", "), compareNames);
  return list.rows.map((row) => ({
    key: String(row.id),
    names: [row.name, ...row.otherNames, ...whereOf(row).map((one) => one.text)],
    cells: {
      name: [{ text: row.name, href: publicHref("Place", row.slug) ?? undefined }],
      town: whereOf(row),
      shows: row.shows,
      first: showCell(row.first),
      last: showCell(row.last),
    },
    values: { [NAME_KEY]: ranks.get(row) ?? 0, town: townRanks.get(row) ?? null, shows: row.shows, first: row.firstAt, last: row.lastAt },
    phone: { unit: row.shows === 1 ? "show" : "shows", line: phoneLine(row) },
  }));
}

/**
 * The place list (A4.1, HSA-443, HSA-673): one plain table of every venue, with its town, count of
 * shows and first and last show, most shows first. Every column sorts. The search and the sort run
 * in the browser; Country, State, Town and "Band or player" pick a name, and the server reads the
 * list again.
 */
export function PlaceListView({ list }: { list: PublicPlaceList }) {
  return (
    <PlaceTable
      path={PLACES_LIST.path}
      caption={PLACE_LIST_WORDS.caption}
      searchLabel={PLACE_LIST_WORDS.search}
      columns={COLUMNS}
      rows={placeRows(list)}
      defaults={{ sort: "shows", dir: "desc" }}
      picks={[
        { name: "country", label: PLACE_LIST_WORDS.country, find: PLACE_LIST_WORDS.countryFind, options: list.names.country },
        { name: "state", label: PLACE_LIST_WORDS.state, find: PLACE_LIST_WORDS.stateFind, options: list.names.state },
        { name: "town", label: PLACE_LIST_WORDS.town, find: PLACE_LIST_WORDS.townFind, options: list.names.town },
        { name: "with", label: PLACE_LIST_WORDS.with, find: PLACE_LIST_WORDS.withFind, options: list.names.with },
      ]}
      noun={["venue", "venues"]}
    />
  );
}
