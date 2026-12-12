import type { PublicShowLabel, PublicSongList } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { showDateLine } from "@/lib/data/labels";
import { SETLIST_COUNT_NOTE, SONG_LIST_FORM_WORDS, SONG_LIST_WORDS, WROTE_TABS, gapCellText, publicDate } from "@/lib/data/wording";
import { NAME_KEY, nameRanks, type InstantCellPart, type InstantColumn, type InstantRow } from "@/lib/lists/instant";
import { compareNames } from "@/lib/order/names";
import { SONGS_LIST } from "@/lib/works/song-list";
import { InstantTable } from "@/components/ui/list/instant-table";

const COLUMNS: InstantColumn[] = [
  { key: "title", label: SONG_LIST_FORM_WORDS.colSong, firstDir: "asc", className: "min-w-36 sm:min-w-48" },
  { key: "plays", label: SONG_LIST_WORDS.colSetlists, firstDir: "desc", align: "end" },
  { key: "gap", label: SONG_LIST_FORM_WORDS.colGap, firstDir: "desc", align: "end" },
  { key: "first", label: SONG_LIST_WORDS.colFirst, firstDir: "asc", className: "whitespace-nowrap" },
  { key: "last", label: SONG_LIST_WORDS.colLast, firstDir: "desc", className: "whitespace-nowrap" },
];

/** A show's date as a link; the full date line for a screen reader when the date alone says less. */
function showCell(show: PublicShowLabel | null): InstantCellPart[] {
  if (!show) return [];
  const text = publicDate(show.date).text;
  const full = showDateLine(show);
  return [{ text, href: publicHref("Show", show.slug) ?? undefined, sr: full !== text ? ` (${full})` : undefined }];
}

/** The song list's rows for the instant table: lean, with the counts and gaps from the counting module. */
function songRows(list: PublicSongList): InstantRow[] {
  const ranks = nameRanks(list.rows, (row) => row.title, compareNames);
  return list.rows.map((row) => {
    const rank = ranks.get(row) ?? 0;
    return {
      key: String(row.id),
      names: [row.title, ...row.otherNames],
      tab: row.wrote,
      cells: {
        title: [{ text: row.title, href: publicHref("Work", row.slug) ?? undefined }],
        plays: row.plays,
        gap: gapCellText(row.gap),
        first: showCell(row.first),
        last: showCell(row.last),
      },
      values: { [NAME_KEY]: rank, title: rank, plays: row.plays, gap: row.gap, first: row.firstPosition, last: row.lastPosition },
    };
  });
}

/**
 * The song list (A3.1, HSA-443): one table of every song, with the documented setlists, the gap
 * since the last one, and the first and last documented show. The search, the tabs and the sort
 * run in the browser. "Who sang it" and "Performed by or with" look a name up on the server.
 */
export function SongListView({ list }: { list: PublicSongList }) {
  return (
    <InstantTable
      path={SONGS_LIST.path}
      caption={SONG_LIST_FORM_WORDS.caption}
      searchLabel={SONG_LIST_FORM_WORDS.search}
      columns={COLUMNS}
      rows={songRows(list)}
      defaults={{ sort: "title", dir: "asc" }}
      tabs={{ param: "wrote", label: SONG_LIST_FORM_WORDS.tabs, options: [...WROTE_TABS] }}
      serverFields={[
        { name: "sang", label: SONG_LIST_FORM_WORDS.sang, hint: SONG_LIST_FORM_WORDS.sangHint },
        { name: "with", label: SONG_LIST_FORM_WORDS.with, hint: SONG_LIST_FORM_WORDS.withHint },
      ]}
      noun={["song", "songs"]}
      note={SETLIST_COUNT_NOTE}
    />
  );
}
