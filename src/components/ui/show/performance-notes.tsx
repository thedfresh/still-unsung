import Link from "next/link";
import { TITLE_LINK } from "@/components/ui/styles";
import { FRAGMENT_OF, HUNTER_SAT_OUT_LEAD, OTHER_SINGER_LINE, STOPPED_WORD, UNNAMED_SINGER_LEAD } from "@/lib/data/wording";
import type { NoteSong, PerformanceNotes } from "@/lib/shows/performance-notes";

function SongName({ song }: { song: NoteSong }) {
  const title = song.href ? (
    <Link href={song.href} className={TITLE_LINK}>
      {song.title}
    </Link>
  ) : (
    song.title
  );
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
  return notes.anyOtherSinger || notes.unnamedSung.length > 0 || notes.satOut.length > 0;
}

/**
 * The short lines under On stage (HSA-568): what the title colour means, the songs a singer who is
 * not named sang, and the songs Hunter sat out. So a coloured or grey title always has its
 * explanation. Nothing when the show needs none.
 */
export function SingerLines({ notes }: { notes: PerformanceNotes }) {
  if (!hasSingerLines(notes)) return null;
  return (
    <div className="mt-3 flex flex-col gap-1 text-small text-body">
      {notes.anyOtherSinger && <p>{OTHER_SINGER_LINE}</p>}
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
    </div>
  );
}
