import Link from "next/link";
import { PublicText } from "@/components/ui/public-text";
import { SectionHeading } from "@/components/ui/section-heading";
import { TITLE_LINK } from "@/components/ui/styles";
import type { PublicNote } from "@/lib/data/public/show-types";
import { KNOWN_COUNT_NOTE, SHOW_SECTION_TITLES, statCountAside, statKindLabel } from "@/lib/data/wording";
import { groupShowStats, hasShowStats, type ShowStatLines, type StatSong } from "@/lib/shows/show-stats";
import { ShowPart } from "./show-sections";

/**
 * Show notes (Verbose view): the show's own notes but its journal entries (`Journal`), under one plain heading. The Complete view shows
 * them in "About this show" (`NoteTexts`). A set's notes sit under the set, a song's on its row.
 */
export function ShowNotes({ notes }: { notes: PublicNote[] }) {
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby="show-notes" className="flex flex-col gap-3">
      <SectionHeading id="show-notes" look="band">
        {SHOW_SECTION_TITLES.notes}
      </SectionHeading>
      <NoteTexts notes={notes} />
    </section>
  );
}

/**
 * The show's own notes, no heading. A set's notes sit under that set in the setlist (HSA-582), so
 * they are not repeated here.
 */
export function NoteTexts({ notes }: { notes: PublicNote[] }) {
  return (
    <>
      {notes.map((note) => (
        <PublicText key={note.id} source={note.body} />
      ))}
    </>
  );
}

function SongLink({ song }: { song: StatSong }) {
  return song.href ? (
    <Link href={song.href} className={TITLE_LINK}>
      {song.title}
    </Link>
  ) : (
    <>{song.title}</>
  );
}

/**
 * Firsts and lasts (Complete view, HSA-568; direction C, HSA-572): one line per kind of count, a
 * small grey label then the songs, in setlist order ("Last known performances: A, B"). A rarely
 * played song and a return keep their number in brackets. The counting module decides each count;
 * this section only lists. Then one note: the counts cover only shows with a known setlist.
 * Nothing when the show has none.
 */
export function FirstsAndLasts({ stats }: { stats: ShowStatLines }) {
  if (!hasShowStats(stats)) return null;
  return (
    <ShowPart id="firsts-and-lasts" title={SHOW_SECTION_TITLES.firstsAndLasts} card={false}>
      <ul role="list" className="flex flex-col gap-1.5 text-body">
        {groupShowStats(stats).map((group) => (
          <li key={group.kind}>
            <span className="text-small font-semibold text-muted">{statKindLabel(group.kind, group.songs.length)}:</span>{" "}
            {group.songs.map(({ song, count }, i) => {
              const aside = statCountAside(count);
              return (
                <span key={song.id}>
                  {i > 0 && ", "}
                  <SongLink song={song} />
                  {aside && <span className="text-muted"> ({aside})</span>}
                </span>
              );
            })}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-small text-muted">{KNOWN_COUNT_NOTE}</p>
    </ShowPart>
  );
}
