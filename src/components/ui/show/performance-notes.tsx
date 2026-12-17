import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/ui/section-heading";
import { TITLE_LINK } from "@/components/ui/styles";
import {
  FRAGMENT_OF,
  HUNTER_SAT_OUT_LEAD,
  OTHER_SINGER_LINE,
  PERFORMANCE_NOTES_TITLE,
  SANG_LABEL,
  STOPPED_WORD,
  UNNAMED_SINGER_LEAD,
} from "@/lib/data/wording";
import { PerformerRole } from "@/components/ui/performer-role";
import { publicHref } from "@/lib/record-links";
import { hasPerformanceNotes, type NoteSong, type PerformanceNote, type PerformanceNotes } from "@/lib/shows/performance-notes";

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

function Songs({ songs }: { songs: NoteSong[] }) {
  return songs.map((song, i) => (
    <span key={song.id}>
      {i > 0 && ", "}
      <SongName song={song} />
    </span>
  ));
}

/** One labelled list on a card: "Sang …", "Played on …", "Played in …". Nothing when it is empty. */
function What({ label, children, show }: { label: string; children: ReactNode; show: boolean }) {
  if (!show) return null;
  return (
    <p className="mt-1 text-body">
      <span className="font-semibold text-ink">{label}</span> {children}
    </p>
  );
}

function PersonCard({ note }: { note: PerformanceNote }) {
  const href = publicHref("Person", note.personSlug);
  const instruments = note.instruments.join(", ");
  const hasFacts = instruments !== "" || Boolean(note.role);
  return (
    <Card as="li" stripe className="text-small">
      <p>
        {href ? (
          <Link href={href} className={TITLE_LINK}>
            {note.name}
          </Link>
        ) : (
          <span className="font-medium text-ink">{note.name}</span>
        )}
        {hasFacts && (
          <span className="text-body">
            {" "}
            ({instruments}
            {instruments !== "" && note.role && " · "}
            {note.role && <PerformerRole role={note.role} certainty={note.certainty} />})
          </span>
        )}
      </p>
      <What label={SANG_LABEL} show={note.sang.length > 0}>
        <Songs songs={note.sang} />
      </What>
    </Card>
  );
}

/**
 * Performance notes (Complete view, HSA-382): a card for each person who sang, then a line on
 * the title colour. The setlist's numbered notes say what each fragment was (HSA-491). Nothing
 * when the show has neither.
 */
export function PerformanceNotesSection({ notes }: { notes: PerformanceNotes }) {
  if (!hasPerformanceNotes(notes)) return null;
  return (
    <section aria-labelledby="performance-notes">
      <SectionHeading id="performance-notes" look="band">
        {PERFORMANCE_NOTES_TITLE}
      </SectionHeading>
      {notes.people.length > 0 && (
        <ul role="list" className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {notes.people.map((note) => (
            <PersonCard key={note.key} note={note} />
          ))}
        </ul>
      )}
      {notes.anyOtherSinger && <p className="mt-3 text-small text-body">{OTHER_SINGER_LINE}</p>}
      {notes.unnamedSung.length > 0 && (
        <p className="mt-1 text-small text-body">
          {UNNAMED_SINGER_LEAD} <Songs songs={notes.unnamedSung} />.
        </p>
      )}
      {notes.satOut.length > 0 && (
        <p className="mt-1 text-small text-body" data-sat-out-line>
          {HUNTER_SAT_OUT_LEAD} <Songs songs={notes.satOut} />.
        </p>
      )}
    </section>
  );
}
