import Link from "next/link";
import type { ReactNode } from "react";
import { PublicText } from "@/components/ui/public-text";
import { SectionHeading } from "@/components/ui/section-heading";
import type { PublicLineupLine, PublicRecording } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { OUTSIDE_LINK_NOTE, SHOW_SECTION_TITLES, publicCertaintyWords, guestLineParts, performerRole, quotedWords, recordingTypeName } from "@/lib/data/wording";
import { type StageTalkEntry } from "@/lib/shows/setlist";
import type { RecordingSources } from "@/lib/shows/sources";
import { FLAC_24_LABEL } from "@/lib/recordings/archive-links";
import { CARD_HEADING, HEADING, TITLE_LINK } from "@/components/ui/styles";
import { Card } from "@/components/ui/card";
import { SourceMarks } from "./source-marks";

/**
 * Stage talk and interview segments (round 3): each a quote in the sans, with a band-coloured rule
 * on its left. A plain lead line names the songs beside it ("Between A and B"), then the interview in italics; the colon stays when there is no interview.
 * A talk shows its words as heard when they are public, in curly quotes, else its summary. Both go
 * through the shared text renderer, so a link in them is a link. The "talk" mark in the setlist
 * links to its entry.
 */
export function StageTalk({ entries }: { entries: StageTalkEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby="stage-talk">
      <SectionHeading id="stage-talk">{SHOW_SECTION_TITLES.stageTalk}</SectionHeading>
      <ol role="list" className="flex flex-col gap-5">
        {entries.map((entry) => (
          <li key={entry.id} id={`talk-${entry.number}`} className="border-l-3 border-band-bar py-0.5 pl-4">
            <p className="text-small font-semibold text-body">
              {entry.interview ? entry.lead.replace(/:$/, "") : entry.lead}
              {entry.interview && (
                <span className="font-normal">
                  {" "}
                  · <em>{entry.interview}</em>
                </span>
              )}
            </p>
            {entry.text && (
              <blockquote className={`mt-1.5 text-lead text-ink ${entry.isWords ? "whitespace-pre-line" : ""}`.trim()}>
                <PublicText source={entry.isWords ? quotedWords(entry.text) : entry.text} />
              </blockquote>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * A part of the show page with its heading: a card with a small heading in the Compact view's side
 * column (`card`), else a plain section, as the Complete and Sources views show it.
 */
export function ShowPart({ id, title, card, children }: { id: string; title: string; card: boolean; children: ReactNode }) {
  const heading = (
    <h2 id={id} className={card ? CARD_HEADING : HEADING}>
      {title}
    </h2>
  );
  return card ? (
    <Card as="section" aria-labelledby={id}>
      {heading}
      {children}
    </Card>
  ) : (
    <section aria-labelledby={id}>
      {heading}
      {children}
    </section>
  );
}

/** A lineup person's name, linked to the person's page when the person has one (HSA-254). */
function LineupName({ line }: { line: PublicLineupLine }) {
  const href = publicHref("Person", line.personSlug);
  return href ? (
    <Link href={href} className={TITLE_LINK}>
      {line.name}
    </Link>
  ) : (
    <span className="font-medium text-ink">{line.name}</span>
  );
}

/**
 * One line per person. A member or an absent member: the name, then the instruments and the part.
 * A guest reads as a sentence from `guestLineParts`: "with John Roe on guitar, in Set 2".
 */
function LineupLine({ line, notes }: { line: PublicLineupLine; notes: number[] }) {
  if (line.role === "guest") {
    const { lead, tail } = guestLineParts(line.instruments, line.certainty, line.where);
    return (
      <li className="border-t border-line py-1.5 first:border-t-0 first:pt-0">
        <span className="text-body">{lead}</span>
        <LineupName line={line} />
        <span className="text-body">{tail}</span>
        <SourceMarks notes={notes} />
      </li>
    );
  }
  // A sure member needs no part word; every other part is named.
  const sureMember = line.role === "member" && publicCertaintyWords(line.certainty) === null;
  const facts = [line.instruments.join(", "), sureMember ? "" : performerRole(line.role, line.certainty)].filter((fact) => fact !== "");
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-line py-1.5 first:border-t-0 first:pt-0">
      <span>
        <LineupName line={line} />
        <SourceMarks notes={notes} />
      </span>
      {facts.length > 0 && <span className="text-small text-body">{facts.join(" · ")}</span>}
    </li>
  );
}

/**
 * Who played: one line per person, members first, then every guest as "with X on guitar". The
 * Sources view passes each line's footnotes. `card` gives the card's small heading.
 */
export function Lineup({ lineup, notes, card = false }: { lineup: PublicLineupLine[]; notes?: Map<number, number[]>; card?: boolean }) {
  if (lineup.length === 0) return null;
  return (
    <ShowPart id="lineup" title={SHOW_SECTION_TITLES.whoPlayed} card={card}>
      <ul role="list" className="flex flex-col">
        {lineup.map((line) => (
          <LineupLine key={line.id} line={line} notes={notes?.get(line.id) ?? []} />
        ))}
      </ul>
    </ShowPart>
  );
}

/** The type of a recording as a badge, with its full name for a screen reader. */
/**
 * The type chip. With `href` (the main archive item) the chip opens it too (user, 2026-12-09). The
 * item's name is the same link for keyboards and screen readers, so the chip skips the tab order.
 */
function TypeBadge({ type, href }: { type: string | null; href?: string }) {
  if (!type) return <span className="text-small font-semibold text-ink">Recording</span>;
  const chip = "rounded-full bg-sand px-2 py-1 text-label font-bold uppercase tracking-wide text-ink";
  return (
    <span>
      {href ? (
        <a href={href} rel="noopener noreferrer" tabIndex={-1} aria-hidden="true" className={`${chip} hover:bg-gold hover:text-paper`}>
          {type}
        </a>
      ) : (
        <span aria-hidden="true" className={chip}>
          {type}
        </span>
      )}
      <span className="sr-only">{recordingTypeName(type)}</span>
    </span>
  );
}

function RecordingLine({ recording, sources }: { recording: PublicRecording; sources: RecordingSources | undefined }) {
  const facts = [
    recording.lengthMinutes !== null ? `${recording.lengthMinutes} minutes` : null,
    // In circulation is the usual case: only its absence is worth a word.
    recording.inCirculation ? null : "not in circulation",
    // The taper belongs to the Sources view (the view-level grid).
    sources && recording.taper ? `taped by ${recording.taper}` : null,
  ].filter(Boolean);
  // The type, then the archive item's name as a link (and "FLAC 24" for its 24-bit copy), then any facts.
  return (
    // The list's grid sets the badge column, so every badge lines up (subgrid).
    <li className="col-span-2 grid grid-cols-subgrid items-baseline gap-y-1 border-t border-line py-2 first:border-t-0 first:pt-0">
      <TypeBadge type={recording.type} href={recording.links[0]?.url} />
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-ink">
        {recording.links.map((link) => {
          const copy = link.label === FLAC_24_LABEL;
          const anchor = (
            <a href={link.url} rel="noopener noreferrer" className={`break-all text-gold-darker underline underline-offset-3 ${copy ? "text-label" : "text-small"}`}>
              {link.label}
              <span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
              <span aria-hidden="true"> ↗</span>
            </a>
          );
          // The 24-bit copy reads as a smaller aside: (FLAC 24).
          return copy ? (
            <span key={link.url} className="text-label text-body">
              ({anchor})
            </span>
          ) : (
            <span key={link.url}>{anchor}</span>
          );
        })}
        {facts.length > 0 && <span className="text-small text-body">{facts.join("; ")}</span>}
        {sources && <SourceMarks notes={sources.notes} />}
      </span>
      {sources && sources.supports.length > 0 && (
        <span className="col-start-2 text-small text-body">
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
 * The recordings: a type badge and the links to other sites (an archive item by its name), then
 * the length, and "not in circulation" when so. No source text (user, 2026-12-08). Nothing when the show has none: recordings launch empty. The Sources view passes
 * `sources`: then each recording also names its taper and the claims it supports.
 */
export function Recordings({ recordings, sources, card = false }: { recordings: PublicRecording[]; sources?: RecordingSources[]; card?: boolean }) {
  if (recordings.length === 0) return null;
  return (
    <ShowPart id="recordings" title={SHOW_SECTION_TITLES.recordings} card={card}>
      <ul role="list" className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3">
        {recordings.map((recording) => (
          <RecordingLine key={recording.id} recording={recording} sources={sources?.find((one) => one.id === recording.id)} />
        ))}
      </ul>
    </ShowPart>
  );
}
