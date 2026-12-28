import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { SectionHeading } from "@/components/ui/section-heading";
import type { PublicLineupLine, PublicRecording } from "@/lib/data/public/show-types";
import type { PublicRelease } from "@/lib/data/public/show-releases";
import { publicHref } from "@/lib/record-links";
import { PerformerRole } from "@/components/ui/performer-role";
import { OUTSIDE_LINK_NOTE, RELEASE_LABEL, SANG_LABEL, SHOW_SECTION_TITLES, releaseLinkName, publicCertaintyWords, guestLineParts, recordingTypeName, tapedByText } from "@/lib/data/wording";
import { YOUTUBE_LINK_SYSTEM } from "@/lib/recordings/archive-links";
import { keyOf, type NoteSong, type PerformanceNotes } from "@/lib/shows/performance-notes";
import type { RecordingSources } from "@/lib/shows/sources";
import { ServiceIcon } from "@/components/ui/service-icon";
import { CARD_HEADING, TITLE_LINK } from "@/components/ui/styles";
import { Card } from "@/components/ui/card";
import { SingerLines, Songs, hasSingerLines } from "./performance-notes";
import { SourceMarks } from "./source-marks";

/**
 * A part of the show page with its heading: a card with a small heading, as the Verbose and Sources
 * views show it below the table (`card`), else a plain section with the show page's section
 * heading, a rule to the column's edge (the Complete view, HSA-567).
 */
export function ShowPart({ id, title, card, className, children }: { id: string; title: string; card: boolean; className?: string; children: ReactNode }) {
  return card ? (
    <Card as="section" aria-labelledby={id} className={className}>
      <h2 id={id} className={CARD_HEADING}>
        {title}
      </h2>
      {children}
    </Card>
  ) : (
    <section aria-labelledby={id}>
      <SectionHeading id={id} look="band">
        {title}
      </SectionHeading>
      {children}
    </section>
  );
}

/** A lineup person's name, linked to the person's page when the person has one (HSA-254). */
function LineupName({ line }: { line: Pick<PublicLineupLine, "name" | "personSlug"> }) {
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
function LineupLine({ line, notes, sang = [] }: { line: PublicLineupLine; notes: number[]; sang?: NoteSong[] }) {
  if (line.role === "guest") {
    const { lead, tail } = guestLineParts(line.instruments, line.certainty, line.where);
    return (
      <li className="border-t border-line py-1.5 first:border-t-0 first:pt-0">
        <span className="text-body">{lead}</span>
        <LineupName line={line} />
        <span className="text-body">{tail}</span>
        <SourceMarks notes={notes} />
        <Sang songs={sang} />
      </li>
    );
  }
  // A sure member needs no part word; every other part is named.
  const sureMember = line.role === "member" && publicCertaintyWords(line.certainty) === null;
  const instruments = line.instruments.join(", ");
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-line py-1.5 first:border-t-0 first:pt-0">
      <span>
        <LineupName line={line} />
        <SourceMarks notes={notes} />
      </span>
      {(instruments !== "" || !sureMember) && (
        <span className="text-small text-body">
          {instruments}
          {instruments !== "" && !sureMember && " · "}
          {!sureMember && <PerformerRole role={line.role} certainty={line.certainty} />}
        </span>
      )}
      <Sang songs={sang} />
    </li>
  );
}

/** "sang A, B" on its own line under a person in On stage (HSA-568). Nothing for a person who sang no song. */
function Sang({ songs }: { songs: NoteSong[] }) {
  if (songs.length === 0) return null;
  return (
    <span className="block basis-full text-small text-body">
      {SANG_LABEL} <Songs songs={songs} />
    </span>
  );
}

/**
 * Who played: one line per person, members first, then every guest as "with X on guitar". The
 * Sources view passes each line's footnotes. `card` gives the card's small heading.
 */
export function Lineup({ lineup, notes, card = false }: { lineup: PublicLineupLine[]; notes?: Map<number, number[]>; card?: boolean }) {
  if (lineup.length === 0) return null;
  return (
    <ShowPart id="lineup" title={SHOW_SECTION_TITLES.onStage} card={card}>
      <ul role="list" className="flex flex-col">
        {lineup.map((line) => (
          <LineupLine key={line.id} line={line} notes={notes?.get(line.id) ?? []} />
        ))}
      </ul>
    </ShowPart>
  );
}

/**
 * On stage (Complete view, HSA-568): the bill, then who played (`whoPlayed`), one line per person.
 * A person who sang has the songs on the same line ("sang A, B"), so no person is listed twice; a
 * singer with no lineup line gets a line of their own. Then the lines that name what no person's
 * line can (`SingerLines`). From 1024 px the people are in two columns. Nothing when the show has none of these.
 */
export function OnStage({ bill, lineup, singers }: { bill: string | null; lineup: PublicLineupLine[]; singers: PerformanceNotes }) {
  const byKey = new Map(singers.people.map((person) => [person.key, person]));
  const listed = new Set(lineup.map((line) => keyOf(line)));
  const unlisted = singers.people.filter((person) => !listed.has(person.key));
  if (!bill && lineup.length === 0 && unlisted.length === 0 && !hasSingerLines(singers)) return null;
  return (
    <ShowPart id="on-stage" title={SHOW_SECTION_TITLES.onStage} card={false}>
      {bill && <p className="mb-2 text-body">{bill}</p>}
      {(lineup.length > 0 || unlisted.length > 0) && (
        // Two columns from 1024 px, where the section sits in the wide column. The second line then starts a column, so it has no rule above it.
        <ul role="list" className="flex flex-col lg:grid lg:grid-cols-2 lg:gap-x-12 lg:[&>li:nth-child(2)]:border-t-0 lg:[&>li:nth-child(2)]:pt-0">
          {lineup.map((line) => {
            const key = keyOf(line);
            return <LineupLine key={line.id} line={line} notes={[]} sang={key ? byKey.get(key)?.sang : undefined} />;
          })}
          {unlisted.map((person) => (
            <li key={person.key} className="border-t border-line py-1.5 first:border-t-0 first:pt-0">
              <LineupName line={{ name: person.name, personSlug: person.personSlug }} />
              <Sang songs={person.sang} />
            </li>
          ))}
        </ul>
      )}
      <SingerLines notes={singers} />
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

/** A recording's name longer than this is set in the smaller size, so that most names fit on one line. */
const LONG_NAME = 36;

/** A recording's name, whole. A name too long for its line breaks after a dot, never in the middle of a part that fits. */
function WholeName({ name }: { name: string }) {
  return name.split(/(?<=\.)/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

function RecordingLine({ recording, sources, brief, player }: { recording: PublicRecording; sources: RecordingSources | undefined; brief: boolean; player?: ReactNode }) {
  // The Complete view's brief line names only the taper (HSA-568); the other views keep the length and circulation.
  const facts = brief
    ? [recording.taper ? tapedByText(recording.taper) : null]
    : [
        recording.lengthMinutes !== null ? `${recording.lengthMinutes} minutes` : null,
        // In circulation is the usual case: only its absence is worth a word.
        recording.inCirculation ? null : "not in circulation",
        // The taper belongs to the Sources view (the view-level grid).
        sources && recording.taper ? tapedByText(recording.taper) : null,
      ];
  const shown = facts.filter(Boolean);
  // The type, then the archive item's name as a link, then any facts.
  return (
    // Two columns: the badge, then the name with every fact under or beside it, so the badges line up down the list.
    <li className="col-span-2 grid grid-cols-subgrid items-baseline border-t border-line py-2 text-ink first:border-t-0 first:pt-0">
      <TypeBadge type={recording.type} href={recording.links[0]?.url} />
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
        {recording.links.map((link) => (
          // Researchers know a recording by its name, so the name is never cut: a long one is set smaller and may take a
          // second line in its column (user, 2026-12-28). No space before the arrow, so it never stands alone on a line.
          <a
            key={link.url}
            href={link.url}
            rel="noopener noreferrer"
            data-recording-link
            className={`max-w-full min-w-0 text-gold-darker ${link.label === YOUTUBE_LINK_SYSTEM ? "flex min-h-6 items-center gap-1 self-center" : "wrap-break-word"} ${link.label.length > LONG_NAME ? "text-label tracking-tight" : "text-small"}`}
          >
            {link.label === YOUTUBE_LINK_SYSTEM ? (
              // A video on YouTube shows the site's icon in place of its name (item 230).
              <>
                <ServiceIcon service={YOUTUBE_LINK_SYSTEM} />
                <span className="sr-only">{link.label}</span>
              </>
            ) : (
              <span className="underline underline-offset-3">
                <WholeName name={link.label} />
              </span>
            )}
            {link.label !== YOUTUBE_LINK_SYSTEM && <span aria-hidden="true" data-no-copy="">{"\u00a0↗"}</span>}
            <span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
          </a>
        ))}
        {shown.length > 0 && <span className="text-small text-body">{shown.join("; ")}</span>}
        {sources && <SourceMarks notes={sources.notes} />}
        {/* The player's place, under its recording's links (2026-12-16): the player is built after the launch. */}
        {player && (
          <div data-recording-player className="w-full pt-1">
            {player}
          </div>
        )}
        {sources && sources.supports.length > 0 && (
          <span className="w-full text-small text-body">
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
      </div>
    </li>
  );
}

/**
 * One release that holds songs of the show (items 211 and 213): the "Release" label, the release's
 * name (a link when it has a page) and year, then one link per listening service that has the
 * release. A service shows as its official icon; the link's accessible name is "Live '85 on
 * Spotify". No song titles: each released song has a note in the setlist.
 */
function ReleaseLine({ release }: { release: PublicRelease }) {
  return (
    <li data-release className="col-span-2 grid grid-cols-subgrid items-baseline gap-y-1 border-t border-line py-2 first:border-t-0 first:pt-0">
      <span className="rounded-full bg-sand px-2 py-1 text-label font-bold uppercase tracking-wide text-ink">{RELEASE_LABEL}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-small text-ink">
        <span>
          {release.href ? (
            <Link href={release.href} className={TITLE_LINK}>
              {release.title}
            </Link>
          ) : (
            release.title
          )}
          {release.year !== null && <span className="text-body"> ({release.year})</span>}
        </span>
        {release.links.map((link) => (
          // The link's name is "Live '85 on Spotify": said in full to a screen reader, and the icon's tooltip.
          <a
            key={link.service}
            href={link.url}
            rel="noopener noreferrer"
            title={releaseLinkName(release.title, link.service)}
            data-listen={link.service}
            className="inline-flex min-h-6 min-w-6 items-center justify-center"
          >
            <ServiceIcon service={link.service} />
            <span className="sr-only">
              {releaseLinkName(release.title, link.service)} {OUTSIDE_LINK_NOTE}
            </span>
          </a>
        ))}
      </span>
    </li>
  );
}

/**
 * The recordings: a type badge and the links to other sites (an archive item by its name). No
 * source text (user, 2026-12-08). Nothing when the show has none: recordings launch empty.
 *
 * - `brief` (the Complete view, HSA-568): the type pill, the taper when known, and the links;
 *   `players` puts a player under its recording, the place kept for the player built later.
 * - Else (the Verbose and Sources views): the length too, and "not in circulation" when so. The
 *   Sources view passes `sources`: then each recording also names its taper and the claims it supports.
 * - `releases` (the Complete view): after the recordings, one line per release that holds songs of
 *   the show (`ReleaseLine`). A show with a release and no recording still has the card.
 */
export function Recordings({
  recordings,
  sources,
  card = false,
  brief = false,
  players,
  releases = [],
}: {
  recordings: PublicRecording[];
  sources?: RecordingSources[];
  card?: boolean;
  brief?: boolean;
  players?: ReadonlyMap<number, ReactNode>;
  releases?: readonly PublicRelease[];
}) {
  if (recordings.length === 0 && releases.length === 0) return null;
  return (
    // In a row of cards it takes two places, so a recording's name fits whole.
    <ShowPart id="recordings" title={SHOW_SECTION_TITLES.recordings} card={card} className="md:col-span-2">
      <ul role="list" className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3">
        {recordings.map((recording) => (
          <RecordingLine
            key={recording.id}
            recording={recording}
            sources={sources?.find((one) => one.id === recording.id)}
            brief={brief}
            player={players?.get(recording.id)}
          />
        ))}
        {releases.map((release) => (
          <ReleaseLine key={release.id} release={release} />
        ))}
      </ul>
    </ShowPart>
  );
}
