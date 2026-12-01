import Link from "next/link";
import type { PublicOuterLink, PublicSourceContent, PublicSuite, PublicVersion, PublicWorkLink, PublicWorkPage } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { publicDate } from "@/lib/shows/public-words";
import { certaintyNote, deliveryWords } from "@/lib/shows/review-words";
import { creditView } from "@/lib/works/song-words";

/**
 * The sections of the song page (HSA-252), in the style of the show page. Plain server HTML. A
 * section with nothing to show draws nothing, so the page never shows an empty heading.
 */
export const HEADING = "mb-2 text-lead font-semibold text-band-ink";
export const LINK = "text-gold-darker underline";
/** A link in a short line of facts: at least 24 pixels high, so it is a large enough tap target. */
export const SMALL_LINK = `${LINK} inline-flex min-h-6 items-center`;

/** A work's name as a link to its song page, or plain text when it has none. */
export function WorkName({ work }: { work: PublicWorkLink }) {
  if (work.title === null) return <span className="italic">Title not public</span>;
  const href = publicHref("Work", work.slug);
  return href ? (
    <Link href={href} className={LINK}>
      {work.title}
    </Link>
  ) : (
    <span>{work.title}</span>
  );
}

/** Credits as attributed, with "credited as …" where the printed credit differs (item 67). */
export function Credits({ work }: { work: PublicWorkPage }) {
  const view = creditView(work.credits);
  return (
    <section aria-labelledby="credits">
      <h2 id="credits" className={HEADING}>
        Credits
      </h2>
      {work.traditional && <p>Traditional{view.main.length > 0 ? ", with:" : "."}</p>}
      {view.main.length > 0 ? (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
          {view.main.map((line) => (
            <div key={line.role} className="contents">
              <dt className="font-semibold text-ink">{line.role}</dt>
              <dd>{line.names}</dd>
            </div>
          ))}
        </dl>
      ) : (
        !work.traditional && <p className="italic text-body">No credit is recorded yet.</p>
      )}
      {view.mainIsCredited && <p className="mt-1 text-small text-body">As printed on a release or in a book.</p>}
      {view.creditedAs.length > 0 && (
        <p className="mt-2 text-small text-body">
          Credited as: {view.creditedAs.map((line) => `${line.role.toLowerCase()}, ${line.names}`).join("; ")}.
        </p>
      )}
    </section>
  );
}

/** The facts about the work: kind, written, written for, default singer and delivery. */
export function SongFacts({ work }: { work: PublicWorkPage }) {
  const written = work.written.dateYear !== null || work.written.dateAsWritten ? publicDate(work.written).text : null;
  const delivery = work.defaultDelivery && work.defaultDelivery !== "SUNG" ? deliveryWords(work.defaultDelivery) : null;
  const facts: [string, string][] = [
    ["Kind", work.kind + (work.workingTitle ? " (a working title)" : "")],
    ...(written ? [["Written", written] as [string, string]] : []),
    ...(work.writtenFor ? [["Written for", `${work.writtenFor.name}${certaintyNote(work.writtenFor.certainty)}`] as [string, string]] : []),
    ...work.singers.map((singer): [string, string] => ["Usual singer", `${singer.name ?? "not known"}${singer.band ? ` (with ${singer.band})` : ""}`]),
    ...(delivery ? [["Usually", delivery] as [string, string]] : []),
  ];
  return (
    <section aria-labelledby="about-song">
      <h2 id="about-song" className={HEADING}>
        About the song
      </h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
        {facts.map(([label, value], i) => (
          <div key={`${label}-${i}`} className="contents">
            <dt className="font-semibold text-ink">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function versionFacts(version: PublicVersion): string {
  const date = version.date.dateYear !== null ? publicDate(version.date).text : null;
  const from = version.firstKnownFrom ? `first known from ${version.firstKnownFrom}${certaintyNote(version.firstKnownFromCertainty)}` : null;
  const sources = version.sources.length > 0 ? `in ${version.sources.join("; ")}` : null;
  return [version.of === "TUNE" ? "tune" : "words", version.usual ? "the usual version" : null, date, from, sources].filter(Boolean).join(", ");
}

/** Versions and their variants (A3.4), by name and source. Never their wording (item 88). */
export function Versions({ versions }: { versions: PublicVersion[] }) {
  if (versions.length === 0) return null;
  return (
    <section aria-labelledby="versions">
      <h2 id="versions" className={HEADING}>
        Versions and variants
      </h2>
      <ul role="list" className="flex flex-col gap-2">
        {versions.map((version) => (
          <li key={version.id}>
            <span className="font-medium text-ink">{version.name}</span> <span className="text-small text-body">({versionFacts(version)})</span>
            {version.variants.length > 0 && (
              <ul role="list" className="ml-4 mt-1 flex flex-col gap-1 border-l-4 border-band-border pl-3 text-small">
                {version.variants.map((variant) => (
                  <li key={variant.id}>
                    Variant: {variant.name}
                    {variant.firstKnownFrom && <span className="text-body"> (first known from {variant.firstKnownFrom})</span>}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SourceLine({ source }: { source: PublicSourceContent }) {
  const date = source.date.dateYear !== null ? publicDate(source.date) : null;
  return (
    <li>
      <cite>{source.title}</cite>
      {date && (
        <>
          {" "}
          ({date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text})
        </>
      )}
      {source.place && <span className="text-small text-body">, {source.place}</span>}
    </li>
  );
}

/** The albums the work is on, then the other sources that carry it (a book, a songbook). */
export function Releases({ sources }: { sources: PublicSourceContent[] }) {
  if (sources.length === 0) return null;
  const albums = sources.filter((source) => source.kind === "album");
  const other = sources.filter((source) => source.kind !== "album");
  return (
    <section aria-labelledby="releases">
      <h2 id="releases" className={HEADING}>
        Albums and other sources
      </h2>
      {albums.length > 0 && (
        <div className="mb-2">
          <h3 className="font-semibold text-ink">On albums</h3>
          <ul role="list" className="flex flex-col gap-1">
            {albums.map((source) => (
              <SourceLine key={source.id} source={source} />
            ))}
          </ul>
        </div>
      )}
      {other.length > 0 && (
        <div>
          <h3 className="font-semibold text-ink">Also in</h3>
          <ul role="list" className="flex flex-col gap-1">
            {other.map((source) => (
              <SourceLine key={source.id} source={source} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** A suite's parts (item 143): the official order, and the works also part of it at times. */
export function SuiteParts({ suite, partOf }: { suite: PublicSuite | null; partOf: PublicWorkLink[] }) {
  if (!suite && partOf.length === 0) return null;
  return (
    <section aria-labelledby="suite">
      <h2 id="suite" className={HEADING}>
        {suite ? "Parts of the suite" : "Part of a suite"}
      </h2>
      {suite && suite.parts.length > 0 && (
        <ol className="list-decimal pl-6">
          {suite.parts.map((part) => (
            <li key={part.id}>
              <WorkName work={part} />
            </li>
          ))}
        </ol>
      )}
      {suite && suite.parts.length === 0 && <p className="italic text-body">No official order is recorded.</p>}
      {suite && suite.alsoAtTimes.length > 0 && (
        <div className="mt-2">
          <h3 className="font-semibold text-ink">Also part of it at times</h3>
          <ul role="list" className="flex flex-col gap-1">
            {suite.alsoAtTimes.map((item) => (
              <li key={item.work.id}>
                <WorkName work={item.work} />
                {item.date.dateYear !== null && <span className="text-small text-body"> ({publicDate(item.date).text})</span>}
                {certaintyNote(item.certainty)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {partOf.length > 0 && (
        <p className={suite ? "mt-2" : ""}>
          Part of:{" "}
          {partOf.map((work, i) => (
            <span key={work.id}>
              {i > 0 && ", "}
              <WorkName work={work} />
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

/** Pages about the work elsewhere: verified outside IDs with a web address. */
export function OutsideLinks({ links, about = "the song" }: { links: PublicOuterLink[]; about?: string }) {
  if (links.length === 0) return null;
  return (
    <section aria-labelledby="outside-links">
      <h2 id="outside-links" className={HEADING}>
        Elsewhere
      </h2>
      <ul role="list" className="flex flex-col gap-1">
        {links.map((link) => (
          <li key={link.url}>
            <a href={link.url} rel="noopener noreferrer" className={LINK}>
              {link.label}
              <span className="sr-only"> (opens a page about {about} on another site)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
