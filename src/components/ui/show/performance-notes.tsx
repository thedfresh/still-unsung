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
  PLAYED_IN_LABEL,
  PLAYED_ON_LABEL,
  SANG_LABEL,
  STOPPED_WORD,
  UNNAMED_SINGER_LEAD,
  fragmentsLead,
  performerRole,
} from "@/lib/data/wording";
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
  const facts = [note.instruments.join(", "), note.role ? performerRole(note.role, note.certainty) : ""].filter((fact) => fact !== "");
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
        {facts.length > 0 && <span className="text-body"> ({facts.join(" · ")})</span>}
      </p>
      <What label={SANG_LABEL} show={note.sang.length > 0}>
        <Songs songs={note.sang} />
      </What>
      <What label={PLAYED_ON_LABEL} show={note.playedOn.length > 0}>
        <Songs songs={note.playedOn} />
      </What>
      <What label={PLAYED_IN_LABEL} show={note.playedIn.length > 0}>
        {note.playedIn.join(", ")}
      </What>
    </Card>
  );
}

/**
 * Performance notes (Compact view, HSA-382): a card for each person who sang or played as a
 * guest, then a line on the title colour and a line of the fragments. It replaces the footnote
 * numbers. Nothing when the show has neither.
 */
export function PerformanceNotesSection({ notes }: { notes: PerformanceNotes }) {
  if (!hasPerformanceNotes(notes)) return null;
  return (
    <section aria-labelledby="performance-notes">
      <SectionHeading id="performance-notes">{PERFORMANCE_NOTES_TITLE}</SectionHeading>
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
      {notes.fragments.length > 0 && (
        <p className="mt-1 text-small text-body">
          {fragmentsLead(notes.fragments.length, notes.fragments.filter((song) => song.aborted).length)} <Songs songs={notes.fragments.map((song) => ({ ...song, fragment: false, aborted: false }))} />.
        </p>
      )}
    </section>
  );
}
