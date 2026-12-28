import type { PublicPlaceList } from "@/lib/data/public/place-types";
import { PLACE_LIST_WORDS, showsText } from "@/lib/data/wording";
import { NAME_KEY, nameRanks, phoneDates, type InstantColumn, type InstantGroup, type InstantPhonePart, type InstantRow } from "@/lib/lists/instant";
import { compareNames } from "@/lib/order/names";
import { PLACES_LIST } from "@/lib/places/place-list";
import { publicHref } from "@/lib/record-links";
import { island } from "@/components/ui/island";
import { InstantTable } from "@/components/ui/list/instant-table";
import { showCell } from "@/components/ui/list/show-cell";

/** The list: an island on the plain public server (HSA-610), so it filters and sorts in the page. */
const PlaceTable = island("instant-table", InstantTable);

const COLUMNS: InstantColumn[] = [
  { key: "name", label: PLACE_LIST_WORDS.colPlace, firstDir: "asc", className: "sm:min-w-48", phone: "name" },
  { key: "town", label: PLACE_LIST_WORDS.colTown, firstDir: "asc", phone: "hidden" },
  { key: "shows", label: PLACE_LIST_WORDS.colShows, firstDir: "desc", align: "end", phone: "count" },
  { key: "first", label: PLACE_LIST_WORDS.colFirst, firstDir: "asc", className: "whitespace-nowrap", phone: "hidden" },
  { key: "last", label: PLACE_LIST_WORDS.colLast, firstDir: "desc", className: "whitespace-nowrap", phone: "hidden" },
];

/** What each date of a phone row is, for a screen reader. */
const PHONE_DATE_LEADS = { first: "First show", last: "Last show", only: "Show" };

/** A place's second line on a phone: its town and region, then its first and last show (one date for one show). */
function phoneLine(row: PublicPlaceList["rows"][number], towns: { name: string; slug: string | null }[]): InstantPhonePart[] {
  const dates = phoneDates(showCell(row.first)[0], showCell(row.last)[0], row.first?.id === row.last?.id, PHONE_DATE_LEADS);
  const where: InstantPhonePart[] = towns.flatMap((town, i): InstantPhonePart[] => [...(i > 0 ? [{ text: ", ", sep: true }] : []), { text: town.name, href: publicHref("Place", town.slug) ?? undefined }]);
  return where.length > 0 && dates.length > 0 ? [...where, { text: " · ", sep: true }, ...dates] : [...where, ...dates];
}

/** The place list's rows for the instant table: the venue, its town and region, its count of shows and its first and last show. */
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
      first: showCell(row.first),
      last: showCell(row.last),
    },
    values: { [NAME_KEY]: ranks.get(row) ?? 0, town: townRanks.get(row) ?? null, shows: row.shows, first: row.firstAt, last: row.lastAt },
    group: String(row.rootId),
    phone: { unit: row.shows === 1 ? "show" : "shows", line: phoneLine(row, where(row)) },
  }));
}

/**
 * The countries above the table (HSA-489): a country shows while one of its venues shows, and sorts
 * by the table's column. A venue or town sort orders them by name; first and last by their own span.
 */
function placeGroups(list: PublicPlaceList): InstantGroup[] {
  const ranks = nameRanks(list.roots, (root) => root.name, compareNames);
  return list.roots.map((root) => {
    const rank = ranks.get(root) ?? 0;
    return {
      key: String(root.id),
      cell: [{ text: root.name, href: publicHref("Place", root.slug) ?? undefined }],
      note: showsText(root.shows),
      values: { [NAME_KEY]: rank, town: rank, shows: root.shows, first: root.firstAt, last: root.lastAt },
    };
  });
}

/** The place list (A4.1, HSA-443, HSA-489): one table of every venue, with its town, region, count of shows and first and last show, under the countries. The search and the sort run in the browser. */
export function PlaceListView({ list }: { list: PublicPlaceList }) {
  return (
    <PlaceTable
      path={PLACES_LIST.path}
      caption={PLACE_LIST_WORDS.caption}
      searchLabel={PLACE_LIST_WORDS.search}
      columns={COLUMNS}
      rows={placeRows(list)}
      defaults={{ sort: "shows", dir: "desc" }}
      noun={["venue", "venues"]}
      groups={{ heading: PLACE_LIST_WORDS.browse, intro: PLACE_LIST_WORDS.browseIntro, items: placeGroups(list) }}
      tableHeading={PLACE_LIST_WORDS.table}
    />
  );
}
