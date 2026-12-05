import Link from "next/link";
import { PublicText } from "@/components/ui/public-text";
import { HEADING, LINK } from "@/components/ui/styles";
import type { PublicNote } from "@/lib/data/public/show-types";
import { COMEBACK_LABEL, FINAL_LABEL, FIRST_LABEL, ONLY_LABEL, SHOW_SECTION_TITLES, comebackGapText, footnoteMark, setNoteLead } from "@/lib/data/wording";
import type { Footnote, SetlistSet } from "@/lib/shows/setlist";
import { hasShowStats, type ShowStatLines, type StatSong } from "@/lib/shows/show-stats";

/**
 * Notes (Show view): the show's notes, the notes of each set, then the numbered footnotes
 * ("[1] …") behind the markers in the setlist. One section, one plain heading.
 */
export function ShowNotes({ notes, sets, footnotes }: { notes: PublicNote[]; sets: SetlistSet[]; footnotes: Footnote[] }) {
  const setNotes = sets.filter((set) => set.notes.length > 0);
  if (notes.length === 0 && setNotes.length === 0 && footnotes.length === 0) return null;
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
            {sets.length > 1 && <span className="text-small font-semibold text-ink">{setNoteLead(set.label || "Set")}</span>}
            <PublicText source={note.body} />
          </div>
        )),
      )}
      {footnotes.length > 0 && (
        <ol role="list" className="flex flex-col gap-1 text-small">
          {footnotes.map((note) => (
            <li key={note.number} id={`footnote-${note.number}`} className="flex gap-2">
              <span className="min-w-8 font-semibold">{footnoteMark(note.number)}</span>
              <div>{note.markdown ? <PublicText source={note.text} /> : note.text}</div>
            </li>
          ))}
        </ol>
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
function StatLine({ label, songs }: { label: string; songs: StatSong[] }) {
  if (songs.length === 0) return null;
  return (
    <div>
      <dt className="font-semibold text-ink">{label}</dt>
      <dd>
        {songs.map((song, i) => (
          <span key={song.id}>
            {i > 0 && ", "}
            <SongLink song={song} />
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
        {stats.comebacks.length > 0 && (
          <div>
            <dt className="font-semibold text-ink">{COMEBACK_LABEL}</dt>
            <dd>
              {stats.comebacks.map((song, i) => (
                <span key={song.id}>
                  {i > 0 && "; "}
                  <SongLink song={song} /> <span className="text-small text-body">({comebackGapText(song.gap)})</span>
                </span>
              ))}
            </dd>
          </div>
        )}
        <StatLine label={ONLY_LABEL} songs={stats.onlys} />
        <StatLine label={FINAL_LABEL} songs={stats.finals} />
      </dl>
    </section>
  );
}
