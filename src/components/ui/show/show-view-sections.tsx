import Link from "next/link";
import { PublicText } from "@/components/ui/public-text";
import { HEADING, LINK } from "@/components/ui/styles";
import type { PublicNote } from "@/lib/data/public/show-types";
import { COMEBACK_LABEL, FINAL_LABEL, FIRST_LABEL, ONLY_LABEL, SHOW_SECTION_TITLES, comebackGapText, setLabelOf, setNoteLead } from "@/lib/data/wording";
import type { SetlistSet } from "@/lib/shows/setlist";
import { hasShowStats, type ShowStatLines, type StatSong } from "@/lib/shows/show-stats";

/**
 * Notes (Compact view): the show's notes, then the notes of each set. One section, one plain
 * heading. A song's own notes are in the Complete view, on its row (HSA-382).
 */
export function ShowNotes({ notes, sets }: { notes: PublicNote[]; sets: SetlistSet[] }) {
  const setNotes = sets.filter((set) => set.notes.length > 0);
  if (notes.length === 0 && setNotes.length === 0) return null;
  return (
    <section aria-labelledby="show-notes" className="flex flex-col gap-3">
      <h2 id="show-notes" className={HEADING}>
        {SHOW_SECTION_TITLES.notes}
      </h2>
      {notes.map((note) => (
        <PublicText key={note.id} source={note.body} />
      ))}
      {setNotes.map((set) =>
        set.notes.map((note) => (
          <div key={note.id}>
            {sets.length > 1 && <span className="text-small font-semibold text-ink">{setNoteLead(setLabelOf(set.label))}</span>}
            <PublicText source={note.body} />
          </div>
        )),
      )}
    </section>
  );
}

function SongLink({ song }: { song: StatSong }) {
  return song.href ? (
    <Link href={song.href} className={LINK}>
      {song.title}
    </Link>
  ) : (
    <>{song.title}</>
  );
}

/** One line of the Stats section: a label, then its songs, comma-separated. Nothing when there are none. */
function StatLine<T extends StatSong>({ label, songs, suffix, separator = ", " }: { label: string; songs: T[]; suffix?: (song: T) => string; separator?: string }) {
  if (songs.length === 0) return null;
  return (
    <div>
      <dt className="font-semibold text-ink">{label}</dt>
      <dd>
        {songs.map((song, i) => (
          <span key={song.id}>
            {i > 0 && separator}
            <SongLink song={song} />
            {suffix && <span className="text-small text-body"> ({suffix(song)})</span>}
          </span>
        ))}
      </dd>
    </div>
  );
}

/** Stats (Show view): firsts, comebacks, onlys and finals, from the counting module. Nothing when the show has none. */
export function ShowStats({ stats }: { stats: ShowStatLines }) {
  if (!hasShowStats(stats)) return null;
  return (
    <section aria-labelledby="show-stats">
      <h2 id="show-stats" className={HEADING}>
        {SHOW_SECTION_TITLES.stats}
      </h2>
      <dl className="flex flex-col gap-2">
        <StatLine label={FIRST_LABEL} songs={stats.firsts} />
        <StatLine label={COMEBACK_LABEL} songs={stats.comebacks} suffix={(song) => comebackGapText(song.gap)} separator="; " />
        <StatLine label={ONLY_LABEL} songs={stats.onlys} />
        <StatLine label={FINAL_LABEL} songs={stats.finals} />
      </dl>
    </section>
  );
}
