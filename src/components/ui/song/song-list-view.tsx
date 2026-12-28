import type { PublicSongList } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { HEARD_ONLY_COUNT, SETLIST_COUNT_NOTE, SONG_LIST_FORM_WORDS, SONG_LIST_WORDS, WROTE_TABS, heardOnlyPill } from "@/lib/data/wording";
import { NAME_KEY, nameRanks, phoneDates, type InstantColumn, type InstantRow } from "@/lib/lists/instant";
import { compareNames } from "@/lib/order/names";
import { SONGS_LIST } from "@/lib/works/song-list";
import { island } from "@/components/ui/island";
import { InstantTable } from "@/components/ui/list/instant-table";
import { showCell } from "@/components/ui/list/show-cell";

/** The list: an island on the plain public server (HSA-609), so it filters and sorts in the page. */
const SongTable = island("instant-table", InstantTable);

/** What each date of a phone row is, for a screen reader. */
const PHONE_DATE_LEADS = { first: "First documented", last: "Last documented", only: "Documented" };

const COLUMNS: InstantColumn[] = [
  { key: "title", label: SONG_LIST_FORM_WORDS.colSong, firstDir: "asc", className: "sm:min-w-48", phone: "name" },
  { key: "plays", label: SONG_LIST_WORDS.colSetlists, firstDir: "desc", align: "end", phone: "count" },
  { key: "first", label: SONG_LIST_WORDS.colFirst, firstDir: "asc", className: "whitespace-nowrap", phone: "hidden" },
  { key: "last", label: SONG_LIST_WORDS.colLast, firstDir: "desc", className: "whitespace-nowrap", phone: "hidden" },
];

/** The song list's rows for the instant table: lean, with the counts from the counting module. */
function songRows(list: PublicSongList): InstantRow[] {
  const ranks = nameRanks(list.rows, (row) => row.title, compareNames);
  return list.rows.map((row) => {
    const rank = ranks.get(row) ?? 0;
    // A song only heard (a fragment, a quote) is listed muted, with how it was heard (HSA-581).
    const pill = heardOnlyPill(row.heardOnly) ?? undefined;
    return {
      key: String(row.id),
      names: [row.title, ...row.otherNames],
      tab: row.wrote,
      uncounted: row.plays === 0,
      muted: pill !== undefined,
      cells: {
        title: [{ text: row.title, href: publicHref("Work", row.slug) ?? undefined, pill }],
        plays: pill ? HEARD_ONLY_COUNT : row.plays,
        first: showCell(row.first),
        last: showCell(row.last),
      },
      values: { [NAME_KEY]: rank, title: rank, plays: row.plays, first: row.firstPosition, last: row.lastPosition },
      // On a phone: the number at the right of the name, then the first and last dates (one date for one show).
      phone: {
        unit: row.plays === 1 ? "setlist" : "setlists",
        line: phoneDates(showCell(row.first)[0], showCell(row.last)[0], row.first?.id === row.last?.id, PHONE_DATE_LEADS),
      },
    };
  });
}

/**
 * The song list (A3.1, HSA-443): one table of every song, with the documented setlists and the
 * first and last documented show. A song only heard is muted, with a pill of how (HSA-581) (HSA-489 dropped the gap: Hunter's career is over). It opens sorted by
 * count, most first (user, 2026-12-23). The search, "Written by" and the sort run in the browser.
 * "Sung by" and "Played with" pick a name from a list; the server reads the list again.
 */
export function SongListView({ list }: { list: PublicSongList }) {
  return (
    <SongTable
      path={SONGS_LIST.path}
      caption={SONG_LIST_FORM_WORDS.caption}
      searchLabel={SONG_LIST_FORM_WORDS.search}
      columns={COLUMNS}
      rows={songRows(list)}
      defaults={{ sort: "plays", dir: "desc" }}
      tabs={{ param: "wrote", label: SONG_LIST_FORM_WORDS.tabs, options: [...WROTE_TABS] }}
      picks={[
        { name: "sang", label: SONG_LIST_FORM_WORDS.sang, find: SONG_LIST_FORM_WORDS.sangFind, options: list.names.sang },
        { name: "with", label: SONG_LIST_FORM_WORDS.with, find: SONG_LIST_FORM_WORDS.withFind, options: list.names.with },
      ]}
      noun={["song", "songs"]}
      note={SETLIST_COUNT_NOTE}
    />
  );
}
