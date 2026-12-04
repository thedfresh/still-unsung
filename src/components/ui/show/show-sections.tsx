import Link from "next/link";
import type { PublicLineupLine, PublicRecording } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { SHOW_SECTION_TITLES } from "@/lib/data/wording";
import { lineupText, type StageTalkEntry } from "@/lib/shows/setlist";
import type { RecordingSources } from "@/lib/shows/sources";
import { HEADING } from "@/components/ui/styles";
import { SourceMarks } from "./source-marks";

/**
 * Stage talk and interview segments, each named by the songs beside it ("Before A:", "After A:",
 * "Between A and B:"). A talk shows its words as heard when they are public, else its summary.
 * The "Talk n" marker in the setlist links to its entry.
 */
export function StageTalk({ entries }: { entries: StageTalkEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby="stage-talk">
      <h2 id="stage-talk" className={HEADING}>
        {SHOW_SECTION_TITLES.stageTalk}
      </h2>
      <ol role="list" className="flex flex-col gap-2">
        {entries.map((entry) => (
          <li key={entry.id} id={`talk-${entry.number}`} className="border-l-4 border-band-border pl-3">
            <span className="font-semibold text-ink">{entry.lead}</span>
            {entry.interview && <span className="text-small text-body"> ({entry.interview})</span>}{" "}
            {entry.text &&
              (entry.isWords ? <span className="whitespace-pre-line break-words font-serif italic">{`“${entry.text}”`}</span> : entry.text)}
          </li>
        ))}
      </ol>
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
        {SHOW_SECTION_TITLES.whoPlayed}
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
