import { Fragment, type ReactNode } from "react";
import type { PublicOuterLink, PublicSourceContent, PublicSuite, PublicVersion, PublicWorkLink, PublicWorkPage } from "@/lib/data/public/work-types";
import { OUTSIDE_LINK_NOTE, usualLeadsFact, publicCertaintyWords, creditView, deliveryWords, lyricsLinkText, publicDate } from "@/lib/data/wording";
import { isAlbumKind } from "@/lib/data/sources/album";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { RecordName } from "@/components/ui/list/record-name";
import { Facts } from "@/components/ui/record/facts";
import { SectionHeading } from "@/components/ui/section-heading";
import { LINK } from "@/components/ui/styles";
import { OUTSIDE_LINK } from "@/lib/outside-link";

/**
 * The sections of the song page (HSA-252), in the style of the show page. Plain server HTML. A
 * section with nothing to show draws nothing, so the page never shows an empty heading.
 */

/** A work's name as a link to its song page, or plain text when it has none. */
export function WorkName({ work }: { work: PublicWorkLink }) {
  if (work.title === null) return <span className="italic">Title not public</span>;
  return <RecordName kind="Work" name={work.title} slug={work.slug} />;
}

/** A link to a page with the song's words on another site (Whitegum), with its screen-reader note. */
function LyricsLink({ link }: { link: PublicOuterLink }) {
  return (
    <a href={link.url} {...OUTSIDE_LINK} className={`${LINK} inline-flex min-h-6 items-center font-semibold`}>
      {lyricsLinkText(link.label)}
      <span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
      <span aria-hidden="true" data-no-copy="">&nbsp;↗</span>
    </a>
  );
}

/**
 * The credits under the song's title: the stored credits as attributed, "Words: … · Music:
 * …" (one "Words and Music: …" when the same people wrote both), with "credited as …" where the printed credit differs (item 67), then the links to read the
 * words on another site. The credits are what the curators recorded; the page adds no rule of its own.
 */
export function CreditsLine({ work }: { work: PublicWorkPage }) {
  const view = creditView(work.credits);
  const reading = work.links.filter((link) => link.forReading);
  const parts: ReactNode[] = [
    ...(work.traditional ? ["Traditional"] : []),
    ...view.main.map((line) => (
      <span key={line.role}>
        {line.role}: <span className="font-semibold text-ink">{line.names}</span>
      </span>
    )),
    ...(view.main.length === 0 && !work.traditional ? [<span key="none" className="italic">No credit is recorded yet.</span>] : []),
    ...reading.map((link) => <LyricsLink key={link.url} link={link} />),
  ];
  return (
    <div className="flex flex-col gap-1 text-body">
      <p className="flex flex-wrap items-center gap-x-2">
        {parts.map((part, i) => (
          <Fragment key={i}>
            {i > 0 && <span aria-hidden="true">·</span>}
            {part}
          </Fragment>
        ))}
      </p>
      {view.mainIsCredited && <p className="text-small">As printed on a release or in a book.</p>}
      {view.creditedAs.length > 0 && (
        <p className="text-small">Credited as: {view.creditedAs.map((line) => `${line.role.toLowerCase()}, ${line.names}`).join("; ")}.</p>
      )}
    </div>
  );
}

/** The facts about the work: written, written for, default singer and delivery. With none, the section and its heading are left out. */
export function SongFacts({ work }: { work: PublicWorkPage }) {
  const facts = songFactRows(work);
  if (facts.length === 0) return null;
  return <Facts id="about-song" title="About the song" facts={facts} />;
}

/** The rows of the "About the song" section; empty when the page has none. */
export function songFactRows(work: PublicWorkPage): [string, ReactNode][] {
  const written = work.written.dateYear !== null || work.written.dateAsWritten ? publicDate(work.written).text : null;
  const delivery = work.defaultDelivery && work.defaultDelivery !== "SUNG" ? deliveryWords(work.defaultDelivery) : null;
  const facts: [string, ReactNode][] = [
    ...(written ? [["Written", written] as [string, ReactNode]] : []),
    ...(work.writtenFor
      ? [
          [
            "Written for",
            <>
              {work.writtenFor.name}
              <UncertainMark doubt={publicCertaintyWords(work.writtenFor.certainty)} />
            </>,
          ] as [string, ReactNode],
        ]
      : []),
    ...(work.singers.length > 0 ? [usualLeadsFact(work.singers.map((singer) => singer.name))] : []),
    ...(delivery ? [["Usually", delivery] as [string, ReactNode]] : []),
  ];
  return facts;
}

function versionFacts(version: PublicVersion): ReactNode {
  const date = version.date.dateYear !== null ? publicDate(version.date).text : null;
  const from = version.firstKnownFrom ? (
    <>
      first known from {version.firstKnownFrom}
      <UncertainMark doubt={publicCertaintyWords(version.firstKnownFromCertainty)} />
    </>
  ) : null;
  const sources = version.sources.length > 0 ? `in ${version.sources.join("; ")}` : null;
  const parts = [version.of === "TUNE" ? "tune" : "words", version.usual ? "the usual version" : null, date, from, sources].filter((part) => part !== null);
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 && ", "}
      {part}
    </Fragment>
  ));
}

/** Versions and their variants (A3.4), by name and source. Never their wording (item 88). */
export function Versions({ versions }: { versions: PublicVersion[] }) {
  if (versions.length === 0) return null;
  return (
    <section aria-labelledby="versions">
      <SectionHeading id="versions" look="band">
        Versions and variants
      </SectionHeading>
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

function SourceGroup({ title, sources, className }: { title: string; sources: PublicSourceContent[]; className?: string }) {
  if (sources.length === 0) return null;
  return (
    <div className={className}>
      <h3 className="font-semibold text-ink">{title}</h3>
      <ul role="list" className="flex flex-col gap-1">
        {sources.map((source) => (
          <SourceLine key={source.id} source={source} />
        ))}
      </ul>
    </div>
  );
}

/** The albums the work is on, then the other sources that carry it (a book, a songbook). */
export function Releases({ sources }: { sources: PublicSourceContent[] }) {
  if (sources.length === 0) return null;
  const albums = sources.filter((source) => isAlbumKind(source.kind));
  const other = sources.filter((source) => !isAlbumKind(source.kind));
  return (
    <section aria-labelledby="releases">
      <SectionHeading id="releases" look="band">
        Albums and other sources
      </SectionHeading>
      <SourceGroup title="On albums" sources={albums} className="mb-2" />
      <SourceGroup title="Also in" sources={other} />
    </section>
  );
}

/** A suite's parts (item 143): the official order, and the works also part of it at times. */
export function SuiteParts({ suite, partOf }: { suite: PublicSuite | null; partOf: PublicWorkLink[] }) {
  if (!suite && partOf.length === 0) return null;
  return (
    <section aria-labelledby="suite">
      <SectionHeading id="suite" look="band">
        {suite ? "Parts of the suite" : "Part of a suite"}
      </SectionHeading>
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
                <UncertainMark doubt={publicCertaintyWords(item.certainty)} />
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
