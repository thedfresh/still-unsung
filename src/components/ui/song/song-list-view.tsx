import Link from "next/link";
import type { PublicShowLabel, PublicSongList, PublicSongRow } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { publicDate } from "@/lib/shows/public-words";
import type { SongListQuery } from "@/lib/validation/song-list";
import { songListHref } from "@/lib/works/song-list";
import { playsText, showLabelText } from "@/lib/works/song-words";
import { Pager } from "./performances";
import { LINK, SMALL_LINK } from "./song-sections";

const CONTROL = "min-h-11 rounded-control border border-line bg-paper px-3 py-2 text-ink";
const FIELD = "flex flex-col gap-1 text-small font-medium text-ink";

const SORT_LABELS: Record<SongListQuery["sort"], string> = {
  title: "Title",
  plays: "Most played",
  first: "First played",
  last: "Last played",
};

/** The search, sort and filter: a plain GET form, so every view is an address and works with no JavaScript. */
export function SongListForm({ query, list }: { query: SongListQuery; list: PublicSongList }) {
  return (
    <form action="/songs" method="get" role="search" aria-label="Songs" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <div className={FIELD}>
        <label htmlFor="song-search">Search titles</label>
        <input id="song-search" type="search" name="q" defaultValue={query.q} maxLength={100} className={CONTROL} />
      </div>
      <div className={FIELD}>
        <label htmlFor="song-sort">Sort by</label>
        <select id="song-sort" name="sort" defaultValue={query.sort} className={CONTROL}>
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className={FIELD}>
        <label htmlFor="song-played">Show</label>
        <select id="song-played" name="played" defaultValue={query.played} className={CONTROL}>
          <option value="all">All songs ({list.playedCount + list.neverPlayedCount})</option>
          <option value="played">Played ({list.playedCount})</option>
          <option value="never">Never played ({list.neverPlayedCount})</option>
        </select>
      </div>
      <button type="submit" className="min-h-11 rounded-control bg-gold-darker px-4 py-2 font-semibold text-paper hover:bg-ink">
        Show songs
      </button>
    </form>
  );
}

function ShowLink({ label, show }: { label: string; show: PublicShowLabel | null }) {
  if (!show) return null;
  const href = publicHref("Show", show.slug);
  const date = publicDate(show.date).text;
  const full = showLabelText(show);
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
  const href = publicHref("Work", row.slug);
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-2">
      <span className="font-medium text-ink">
        {href ? (
          <Link href={href} className={LINK}>
            {row.title}
          </Link>
        ) : (
          row.title
        )}
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-body">
        {row.plays > 0 && href ? (
          // A count links to the list it counts: the song's performances (CONVENTIONS section 14).
          <Link href={`${href}#performances-section`} className={SMALL_LINK}>
            {playsText(row.plays)}
            <span className="sr-only">, open the list of performances of {row.title}</span>
          </Link>
        ) : (
          <span className={row.plays === 0 ? "font-medium italic text-ink" : ""}>{playsText(row.plays)}</span>
        )}
        <ShowLink label="First" show={row.first} />
        <ShowLink label="Last" show={row.last} />
      </span>
    </li>
  );
}

/** The song list (A3.1): one row per song, with the times played and the first and last show. */
export function SongListView({ query, list }: { query: SongListQuery; list: PublicSongList }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-body">
        {list.total === 0 ? "No song matches." : `${list.total} ${list.total === 1 ? "song" : "songs"}.`} The counts are provisional:
        some counting rules are still open.
      </p>
      {list.rows.length > 0 && (
        <ol role="list">
          {list.rows.map((row) => (
            <Row key={row.id} row={row} />
          ))}
        </ol>
      )}
      <Pager page={list.page} pages={list.pages} href={(page) => songListHref({ ...query, page })} label="Pages of songs" />
    </div>
  );
}
