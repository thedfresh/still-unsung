import Link from "next/link";
import { MarkdownBody } from "@/components/ui/markdown-body";
import type { PublicLineupLine, PublicNote, PublicRecording } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { lineupText, type Footnote, type StageTalkEntry } from "@/lib/shows/setlist";
import type { RecordingSources } from "@/lib/shows/sources";
import { SourceMarks } from "./source-marks";

export const HEADING = "mb-2 text-lead font-semibold text-band-ink";

/** The notes behind the setlist's markers. */
export function Footnotes({ footnotes }: { footnotes: Footnote[] }) {
  if (footnotes.length === 0) return null;
  return (
    <section aria-labelledby="setlist-notes">
      <h2 id="setlist-notes" className={HEADING}>
        Notes on the setlist
      </h2>
      <ol role="list" className="flex flex-col gap-1 text-small">
        {footnotes.map((note) => (
          <li key={note.number} id={`footnote-${note.number}`} className="flex gap-2">
            <span className="min-w-6 font-semibold">{note.number}.</span>
            <div>{note.markdown ? <MarkdownBody source={note.text} /> : note.text}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Stage talk and interview segments. A talk shows its words as heard when they are public, with
 * the summary above them when there is one. With no public words it shows the summary alone, and
 * with neither it shows only its label.
 */
export function StageTalk({ entries }: { entries: StageTalkEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby="stage-talk">
      <h2 id="stage-talk" className={HEADING}>
        Stage talk
      </h2>
      <ol role="list" className="flex flex-col gap-2">
        {entries.map((entry) => (
          <li key={entry.id} id={`talk-${entry.number}`} className="border-l-4 border-band-border pl-3">
            <span className="text-small font-semibold text-body">
              Talk {entry.number}
              {entry.title ? `, from the interview ${entry.title}` : ""}
              {entry.setLabel ? ` (${entry.setLabel})` : ""}:
            </span>{" "}
            {entry.summary}
            {entry.words && <p className="mt-1 whitespace-pre-line break-words font-serif italic">{`“${entry.words}”`}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function ShowNotes({ notes }: { notes: PublicNote[] }) {
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby="show-notes">
      <h2 id="show-notes" className={HEADING}>
        Show notes
      </h2>
      <div className="flex flex-col gap-3">
        {notes.map((note) => (
          <MarkdownBody key={note.id} source={note.body} />
        ))}
      </div>
    </section>
  );
}

/** A lineup line in words, with the name linked to the person's page when the person has one (HSA-254). */
function LineupName({ line }: { line: PublicLineupLine }) {
  const href = publicHref("Person", line.personSlug);
  const text = lineupText(line);
  if (!href || !text.startsWith(line.name)) return <>{text}</>;
  return (
    <>
      <Link href={href} className="text-gold-darker underline">
        {line.name}
      </Link>
      {text.slice(line.name.length)}
    </>
  );
}

/**
 * Who played, with instruments. "From the band's lineup" when the show has no lineup entry of its
 * own. The Sources view passes each line's footnotes.
 */
export function Lineup({ lineup, fromBand, notes }: { lineup: PublicLineupLine[]; fromBand: boolean; notes?: Map<number, number[]> }) {
  if (lineup.length === 0) return null;
  return (
    <section aria-labelledby="lineup">
      <h2 id="lineup" className={HEADING}>
        Who played
      </h2>
      <ul role="list" className="flex flex-col gap-1">
        {lineup.map((line) => (
          <li key={line.id}>
            <LineupName line={line} />
            <SourceMarks notes={notes?.get(line.id) ?? []} />
          </li>
        ))}
      </ul>
      {fromBand && <p className="mt-1 text-small text-body">From the band&apos;s lineup on this date.</p>}
    </section>
  );
}

function RecordingLine({ recording, sources }: { recording: PublicRecording; sources: RecordingSources | undefined }) {
  const facts = [
    recording.type ?? "Recording",
    recording.lengthMinutes !== null ? `${recording.lengthMinutes} minutes` : null,
    recording.inCirculation ? "in circulation" : "not in circulation",
    // The taper belongs to the Sources view (the view-level grid).
    sources && recording.taper ? `taped by ${recording.taper}` : null,
  ].filter(Boolean);
  return (
    <li>
      {facts.join("; ")}
      {sources && <SourceMarks notes={sources.notes} />}
      {recording.links.map((link) => (
        <span key={link.url}>
          {" "}
          <a href={link.url} rel="noopener noreferrer" className="text-gold-darker underline">
            {link.label}
            <span className="sr-only"> (opens the page of the recording)</span>
          </a>
        </span>
      ))}
      {sources && sources.supports.length > 0 && (
        <span className="block text-small text-body">
          Supports:{" "}
          {sources.supports.map((item, i) => (
            <span key={item.note}>
              {i > 0 && "; "}
              {item.claim}
              <SourceMarks notes={[item.note]} />
            </span>
          ))}
        </span>
      )}
    </li>
  );
}

/**
 * The recordings: type, length, in circulation, with links. The Sources view passes `sources`:
 * then each recording also names its taper and the claims it supports.
 */
export function Recordings({ recordings, sources }: { recordings: PublicRecording[]; sources?: RecordingSources[] }) {
  if (recordings.length === 0) return null;
  return (
    <section aria-labelledby="recordings">
      <h2 id="recordings" className={HEADING}>
        Recordings
      </h2>
      <ul role="list" className="flex flex-col gap-2">
        {recordings.map((recording) => (
          <RecordingLine key={recording.id} recording={recording} sources={sources?.find((one) => one.id === recording.id)} />
        ))}
      </ul>
    </section>
  );
}
