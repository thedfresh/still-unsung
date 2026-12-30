import { FRAGMENT_OF, HUNTER_PROBABLY_SAT_OUT_LEAD, HUNTER_SAT_OUT_LEAD, STOPPED_WORD, UNNAMED_SINGER_LEAD } from "@/lib/data/wording";
import type { NoteSong, PerformanceNotes } from "@/lib/shows/performance-notes";
import { SongLink } from "./song-title";

function SongName({ song }: { song: NoteSong }) {
  const title = <SongLink song={song} />;
  if (song.aborted) {
    return (
      <>
        {title}, {STOPPED_WORD}
      </>
    );
  }
  return song.fragment ? (
    <>
      {FRAGMENT_OF} {title}
    </>
  ) : (
    title
  );
}

/** Songs, comma-separated, each linked to its song page. */
export function Songs({ songs }: { songs: NoteSong[] }) {
  return songs.map((song, i) => (
    <span key={song.id}>
      {i > 0 && ", "}
      <SongName song={song} />
    </span>
  ));
}

/** True when the show has a line for `SingerLines`. */
export function hasSingerLines(notes: PerformanceNotes): boolean {
  return notes.unnamedSung.length > 0 || notes.satOut.length > 0 || notes.probablySatOut.length > 0;
}

/**
 * The short lines under On stage (HSA-568): the songs a singer who is not named sang, and the songs
 * Hunter sat out. What the title colour means is in the key under the setlist (`SetlistKey`), not
 * here (user, 2026-12-23). Nothing when the show needs none.
 */
export function SingerLines({ notes }: { notes: PerformanceNotes }) {
  if (!hasSingerLines(notes)) return null;
  return (
    <div className="mt-3 flex flex-col gap-1 text-small text-body">
      {notes.unnamedSung.length > 0 && (
        <p>
          {UNNAMED_SINGER_LEAD} <Songs songs={notes.unnamedSung} />.
        </p>
      )}
      {notes.satOut.length > 0 && (
        <p data-sat-out-line>
          {HUNTER_SAT_OUT_LEAD} <Songs songs={notes.satOut} />.
        </p>
      )}
      {notes.probablySatOut.length > 0 && (
        <p data-probably-sat-out-line>
          {HUNTER_PROBABLY_SAT_OUT_LEAD} <Songs songs={notes.probablySatOut} />.
        </p>
      )}
    </div>
  );
}
