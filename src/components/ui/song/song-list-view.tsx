import Link from "next/link";
import type { PublicShowLabel, PublicSongList, PublicSongRow } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { showDateLine } from "@/lib/data/labels";
import { SETLIST_COUNT_NOTE, SONG_LIST_WORDS, matchCountText, playsText, publicDate } from "@/lib/data/wording";
import type { SongListQuery } from "@/lib/validation/song-list";
import { SONGS_LIST } from "@/lib/works/song-list";
import { CountLink } from "@/components/ui/list/count-link";
import { ListForm, SearchField, SelectField, SortField } from "@/components/ui/list/list-form";
import { ListRow, ListView } from "@/components/ui/list/list-view";
import { RecordName } from "@/components/ui/list/record-name";
import { SMALL_LINK } from "@/components/ui/styles";

/** The search, sort and filter of the song list. */
export function SongListForm({ query }: { query: SongListQuery }) {
  return (
    <ListForm action={SONGS_LIST.path} label="Songs" submit="Show songs">
      <SearchField id="song-search" label="Search titles" value={query.q} />
      <SortField
        id="song-sort"
        value={query.sort}
        options={[
          ["title", "Title"],
          ["plays", SONG_LIST_WORDS.sortMost],
          ["first", SONG_LIST_WORDS.sortFirst],
          ["last", SONG_LIST_WORDS.sortLast],
        ]}
      />
      <SelectField
        id="song-wrote"
        name="wrote"
        label="Who wrote it"
        value={query.wrote}
        options={[
          ["", "Anyone"],
          ["hunter", "Hunter alone"],
          ["hunter-and-others", "Hunter with others"],
          ["others", "Others"],
          ["traditional", "Traditional"],
        ]}
      />
      <SearchField id="song-sang" name="sang" label="Who sang it" value={query.sang} hint="A name, for example Barry Melton." />
      <SearchField id="song-with" name="with" label="Performed by or with" value={query.with} hint="A band or a person, for example Comfort." />
    </ListForm>
  );
}

function ShowLink({ label, show }: { label: string; show: PublicShowLabel | null }) {
  if (!show) return null;
  const href = publicHref("Show", show.slug);
  const date = publicDate(show.date).text;
  const full = showDateLine(show);
  return (
    <span>
      {label}:{" "}
      {href ? (
        <Link href={href} className={SMALL_LINK}>
          {date}
          {full !== date && <span className="sr-only"> ({full})</span>}
        </Link>
      ) : (
        date
      )}
    </span>
  );
}

function Row({ row }: { row: PublicSongRow }) {
  return (
    <ListRow name={<RecordName kind="Work" name={row.title} slug={row.slug} />}>
      <CountLink
        count={row.plays}
        text={playsText(row.plays)}
        path={publicHref("Work", row.slug)}
        section="performances-section"
        opens={`the list of performances of ${row.title}`}
        plainClassName={row.plays === 0 ? "font-medium italic text-ink" : ""}
      />
      <ShowLink label={SONG_LIST_WORDS.rowFirst} show={row.first} />
      <ShowLink label={SONG_LIST_WORDS.rowLast} show={row.last} />
    </ListRow>
  );
}

/** The song list (A3.1): one row per song, with the documented setlists and the first and last documented show. */
export function SongListView({ query, list }: { query: SongListQuery; list: PublicSongList }) {
  return (
    <ListView
      count={`${matchCountText(list.total, "song", "songs")} ${SETLIST_COUNT_NOTE}`}
      list={list}
      row={(row) => <Row row={row} />}
      address={SONGS_LIST}
      query={query}
      label="Pages of songs"
    />
  );
}
