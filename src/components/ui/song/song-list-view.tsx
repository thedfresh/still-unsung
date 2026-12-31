import type { PublicSongList, PublicSongRow } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { HEARD_ONLY_COUNT, SETLIST_COUNT_NOTE, SONG_LIST_FORM_WORDS, SONG_LIST_WORDS, heardOnlyPill } from "@/lib/data/wording";
import { NAME_KEY, nameRanks, type InstantCellPart, type InstantColumn, type InstantPhonePart, type InstantRow } from "@/lib/lists/instant";
import { compareNames } from "@/lib/order/names";
import { SONGS_LIST } from "@/lib/works/song-list";
import { island } from "@/components/ui/island";
import { InstantTable } from "@/components/ui/list/instant-table";
import { showCell } from "@/components/ui/list/show-cell";
import { LIST_ROW_TYPE } from "@/components/ui/styles";

/** The list: an island on the plain public server (HSA-609), so it filters and sorts in the page. */
const SongTable = island("instant-table", InstantTable);

/**
 * A date column. Under 1024 px its cells wrap at a space ("(Late)", "to 1963-05-19"), so the table
 * fits an iPad in portrait; the width holds one date, and `Cell` never breaks inside a date (HSA-682).
 */
const DATE_COLUMN = "sm:min-w-28 lg:whitespace-nowrap";

const COLUMNS: InstantColumn[] = [
  { key: "title", label: SONG_LIST_FORM_WORDS.colSong, firstDir: "asc", className: `sm:min-w-48 ${LIST_ROW_TYPE}`, phone: "name" },
  { key: "wrote", label: SONG_LIST_FORM_WORDS.wrote, firstDir: "asc", phone: "hidden" },
  { key: "plays", label: SONG_LIST_WORDS.colSetlists, firstDir: "desc", align: "end", className: LIST_ROW_TYPE, phone: "count" },
  { key: "first", label: SONG_LIST_WORDS.colFirst, firstDir: "asc", className: DATE_COLUMN, phone: "hidden" },
  { key: "last", label: SONG_LIST_WORDS.colLast, firstDir: "desc", className: DATE_COLUMN, phone: "hidden" },
];

/** The "Written by" cell: the writers joined by "/", each with the "?" of a doubtful credit. */
function writersCell(row: PublicSongRow): InstantCellPart[] {
  return row.writtenBy.names.map((one) => ({ text: one.label, before: "/", doubt: one.doubt ?? undefined }));
}

/** A song's second line on a phone (as drawn): its writers, which a screen reader hears as "Written by". */
function phoneLine(row: PublicSongRow): InstantPhonePart[] {
  return writersCell(row).flatMap((part, i): InstantPhonePart[] => [...(i > 0 ? [{ text: "/", sep: true }] : []), { ...part, lead: i === 0 ? SONG_LIST_FORM_WORDS.wrote : undefined }]);
}

/** The song list's rows for the instant table: lean, with the counts from the counting module. */
function songRows(list: PublicSongList): InstantRow[] {
  const ranks = nameRanks(list.rows, (row) => row.title, compareNames);
  const written = list.rows.filter((row) => row.writtenBy.text !== "");
  const writerRanks = nameRanks(written, (row) => row.writtenBy.text, compareNames);
  return list.rows.map((row) => {
    const rank = ranks.get(row) ?? 0;
    // A song only heard (a fragment, a quote) is listed muted, with how it was heard (HSA-581).
    const pill = heardOnlyPill(row.heardOnly) ?? undefined;
    return {
      key: String(row.id),
      names: [row.title, ...row.otherNames],
      uncounted: row.plays === 0,
      muted: pill !== undefined,
      cells: {
        title: [{ text: row.title, href: publicHref("Work", row.slug) ?? undefined, pill }],
        wrote: writersCell(row),
        plays: pill ? HEARD_ONLY_COUNT : row.plays,
        first: showCell(row.first),
        last: showCell(row.last),
      },
      values: { [NAME_KEY]: rank, title: rank, wrote: writerRanks.get(row) ?? null, plays: row.plays, first: row.firstPosition, last: row.lastPosition },
      // On a phone: the number at the right of the name, then the writers (as drawn).
      phone: { unit: row.plays === 1 ? "setlist" : "setlists", line: phoneLine(row) },
    };
  });
}

/**
 * The song list (A3.1, HSA-443, HSA-673): one plain table of every song, with its writers, the
 * documented setlists and the first and last documented show. A song only heard is muted, with a
 * pill of how (HSA-581). It opens sorted by count, most first, and every column sorts. The search
 * and the sort run in the browser. "Written by", "Sung by" and "Band or player" pick a name from a
 * list; the server reads the list again. Four links under the bar pick who wrote it as a group
 * (HSA-682): Hunter, Hunter with others, Non-Hunter, Traditional. A group and a writer clear each other.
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
      picks={[
        { name: "wrote", label: SONG_LIST_FORM_WORDS.wrote, find: SONG_LIST_FORM_WORDS.wroteFind, options: list.names.wrote },
        { name: "sang", label: SONG_LIST_FORM_WORDS.sang, find: SONG_LIST_FORM_WORDS.sangFind, options: list.names.sang },
        { name: "with", label: SONG_LIST_FORM_WORDS.with, find: SONG_LIST_FORM_WORDS.withFind, options: list.names.with },
      ]}
      choices={{ name: "group", label: SONG_LIST_FORM_WORDS.groups, options: list.groups.options, on: list.groups.on, clears: ["wrote"] }}
      noun={["song", "songs"]}
      note={SETLIST_COUNT_NOTE}
    />
  );
}
