import Link from "next/link";
import { PublicText } from "@/components/ui/public-text";
import { SectionHeading } from "@/components/ui/section-heading";
import { TITLE_LINK } from "@/components/ui/styles";
import type { PublicNote } from "@/lib/data/public/show-types";
import {
  COMEBACK_LABEL,
  FINAL_LIST_LABEL,
  FIRST_LABEL,
  ONLY_LIST_LABEL,
  SETLIST_COUNT_NOTE,
  SHOW_SECTION_TITLES,
  comebackGapText,
  setNoteLead,
} from "@/lib/data/wording";
import type { SetlistSet } from "@/lib/shows/setlist";
import { hasShowStats, type ShowStatLines, type StatSong } from "@/lib/shows/show-stats";
import { ShowPart } from "./show-sections";

/**
 * Show notes (Verbose view): the show's notes, then the notes of each set. One section, one plain
 * heading. The Complete view shows the same notes in "About this show" (`NoteTexts`). A song's own
 * notes are in the Verbose view, on its row (HSA-382).
 */
export function ShowNotes({ notes, sets }: { notes: PublicNote[]; sets: SetlistSet[] }) {
  if (!hasNoteTexts(notes, sets)) return null;
  return (
    <section aria-labelledby="show-notes" className="flex flex-col gap-3">
      <SectionHeading id="show-notes" look="band">
        {SHOW_SECTION_TITLES.notes}
      </SectionHeading>
      <NoteTexts notes={notes} sets={sets} />
    </section>
  );
}

/** True when the show or one of its sets has a public note. */
export function hasNoteTexts(notes: PublicNote[], sets: SetlistSet[]): boolean {
  return notes.length > 0 || sets.some((set) => set.notes.length > 0);
}

/** The show's notes, then each set's notes with its set named when the show has more than one set. No heading. */
export function NoteTexts({ notes, sets }: { notes: PublicNote[]; sets: SetlistSet[] }) {
  const setNotes = sets.filter((set) => set.notes.length > 0);
  return (
    <>
      {notes.map((note) => (
        <PublicText key={note.id} source={note.body} />
      ))}
      {setNotes.map((set) =>
        set.notes.map((note) => (
          <div key={note.id}>
            {sets.length > 1 && <span className="text-small font-semibold text-ink">{setNoteLead(set.label)}</span>}
            <PublicText source={note.body} />
          </div>
        )),
      )}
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

/** One list of the Statistics card: a label, then its songs, comma-separated. Nothing when there are none. */
function StatLine<T extends StatSong>({ label, songs, suffix, separator = ", " }: { label: string; songs: T[]; suffix?: (song: T) => string; separator?: string }) {
  if (songs.length === 0) return null;
  return (
    <div>
      <dt className="text-small font-semibold text-ink">{label}</dt>
      <dd className="mt-1 text-body">
        {songs.map((song, i) => (
          <span key={song.id}>
            {i > 0 && separator}
            <SongLink song={song} />
            {suffix && <span className="text-small"> ({suffix(song)})</span>}
          </span>
        ))}
      </dd>
    </div>
  );
}

/**
 * The Statistics section (Complete view, the slot of "firsts and lasts"): first, comeback, only
 * and final plays, from the counting module. A song played once is only "Only" (the module
 * decides it; this section only lists). Nothing when the show has none (HSA-567).
 */
export function StatsSection({ stats }: { stats: ShowStatLines }) {
  if (!hasShowStats(stats)) return null;
  return (
    <ShowPart id="show-stats" title={SHOW_SECTION_TITLES.stats} card={false}>
      <dl className="flex flex-col gap-3.5">
        <StatLine label={FIRST_LABEL} songs={stats.firsts} />
        <StatLine label={COMEBACK_LABEL} songs={stats.comebacks} suffix={(song) => comebackGapText(song.gap)} separator="; " />
        <StatLine label={ONLY_LIST_LABEL} songs={stats.onlys} />
        <StatLine label={FINAL_LIST_LABEL} songs={stats.finals} />
      </dl>
      <p className="mt-3 text-small text-body">{SETLIST_COUNT_NOTE}</p>
    </ShowPart>
  );
}
