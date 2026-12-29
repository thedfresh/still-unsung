import { Fragment, type ReactNode } from "react";
import type { PublicOuterLink, PublicSourceContent, PublicSuite, PublicWorkLink, PublicWorkPage } from "@/lib/data/public/work-types";
import {
  OUTSIDE_LINK_NOTE,
  PRINTED_CREDIT_NOTE,
  SONG_HEADER_LABELS,
  WORKING_TITLE_NOTE,
  creditView,
  deliveryWords,
  lyricsLinkText,
  publicCertaintyWords,
  publicDate,
  publicDateMark,
  usualLeadsFact,
} from "@/lib/data/wording";
import { isAlbumKind } from "@/lib/data/sources/album";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { RecordName } from "@/components/ui/list/record-name";
import { SectionHeading } from "@/components/ui/section-heading";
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

/** A link to a page with the song's words on another site (Whitegum), as a button beside the title, with its screen-reader note. */
function LyricsLink({ link }: { link: PublicOuterLink }) {
  return (
    <a href={link.url} {...OUTSIDE_LINK} className="inline-flex min-h-11 items-center rounded-full bg-gold-darker px-5 font-semibold text-paper hover:bg-ink">
      {lyricsLinkText(link.label)}
      <span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
      <span aria-hidden="true" data-no-copy="">&nbsp;↗</span>
    </a>
  );
}

/** The links to read the song's words on another site: the header's buttons, at the right of the title (`titleAside`). None: nothing. */
export function LyricsLinks({ work }: { work: PublicWorkPage }) {
  const reading = work.links.filter((link) => link.forReading);
  if (reading.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {reading.map((link) => (
        <LyricsLink key={link.url} link={link} />
      ))}
    </div>
  );
}

/** One fact of the header: a label in the body grey, then the value in the ink. A label with no value stands alone ("Traditional"). */
interface HeaderFact {
  label: string;
  value?: ReactNode;
}

function FactRow({ facts }: { facts: HeaderFact[] }) {
  if (facts.length === 0) return null;
  return (
    <p className="flex flex-wrap gap-x-6 gap-y-1 text-base text-body sm:text-lead">
      {facts.map((fact) => (
        <span key={fact.label}>
          {fact.label}
          {fact.value !== undefined && (
            <>
              {" "}
              <span className="font-semibold text-ink">{fact.value}</span>
            </>
          )}
        </span>
      ))}
    </p>
  );
}

/** The year written, "written for", the usual singer and the usual delivery, as header facts. Each is left out when not recorded. */
function songFacts(work: PublicWorkPage): HeaderFact[] {
  const facts: HeaderFact[] = [];
  if (work.written.dateYear !== null || work.written.dateAsWritten) {
    const written = publicDateMark(work.written);
    facts.push({
      label: SONG_HEADER_LABELS.written,
      value: (
        <>
          {written.text}
          <UncertainMark doubt={written.doubt} />
        </>
      ),
    });
  }
  if (work.writtenFor) {
    facts.push({
      label: SONG_HEADER_LABELS.writtenFor,
      value: (
        <>
          {work.writtenFor.name}
          <UncertainMark doubt={publicCertaintyWords(work.writtenFor.certainty)} />
        </>
      ),
    });
  }
  if (work.singers.length > 0) {
    const [label, value] = usualLeadsFact(work.singers.map((singer) => singer.name));
    facts.push({ label, value });
  }
  const delivery = work.defaultDelivery && work.defaultDelivery !== "SUNG" ? deliveryWords(work.defaultDelivery) : null;
  if (delivery) facts.push({ label: SONG_HEADER_LABELS.usually, value: delivery });
  return facts;
}

/**
 * The song's lines under its title (HSA-664), in order: the working-title note, "Also called A and
 * B", the credits as attributed ("Words … Music …", "Traditional"; item 67), "credited as …"
 * where the printed credit differs, then the year written, "written for", the usual singer and
 * the usual delivery in the same style. With no credit recorded there is no credit line. The
 * credits are what the curators recorded; the page adds no rule of its own.
 */
export function SongHeaderLines({ work }: { work: PublicWorkPage }) {
  const view = creditView(work.credits);
  const credits: HeaderFact[] = [...(work.traditional ? [{ label: SONG_HEADER_LABELS.traditional }] : []), ...view.main.map((line) => ({ label: line.role, value: line.names }))];
  const creditedAs: HeaderFact[] = view.creditedAs.length > 0 ? [{ label: SONG_HEADER_LABELS.creditedAs, value: view.creditedAs.map((line) => `${line.role.toLowerCase()}, ${line.names}`).join("; ") }] : [];
  return (
    <div className="flex flex-col gap-2">
      {work.workingTitle && <p className="text-small text-body">{WORKING_TITLE_NOTE}</p>}
      {work.alsoKnownAs.length > 0 && (
        <p className="text-body">
          {SONG_HEADER_LABELS.alsoCalled}{" "}
          {work.alsoKnownAs.map((name, i) => (
            <Fragment key={name}>
              {i > 0 && (i === work.alsoKnownAs.length - 1 ? " and " : ", ")}
              <span className="font-semibold text-ink">{name}</span>
            </Fragment>
          ))}
        </p>
      )}
      <FactRow facts={[...credits, ...creditedAs, ...songFacts(work)]} />
      {view.mainIsCredited && <p className="text-small text-body">{PRINTED_CREDIT_NOTE}</p>}
    </div>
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

function SourceGroup({ title, sources, className }: { title: string | null; sources: PublicSourceContent[]; className?: string }) {
  if (sources.length === 0) return null;
  return (
    <div className={className}>
      {title && <h3 className="font-semibold text-ink">{title}</h3>}
      <ul role="list" className="flex flex-col gap-1">
        {sources.map((source) => (
          <SourceLine key={source.id} source={source} />
        ))}
      </ul>
    </div>
  );
}

/** The albums the work is on, then the other sources that carry it (a book, a songbook). With albums only, the heading says so and there is no second one. */
export function Releases({ sources }: { sources: PublicSourceContent[] }) {
  if (sources.length === 0) return null;
  const albums = sources.filter((source) => isAlbumKind(source.kind));
  const other = sources.filter((source) => !isAlbumKind(source.kind));
  return (
    <section aria-labelledby="releases">
      <SectionHeading id="releases" look="band">
        {other.length === 0 ? "Albums" : "Albums and other sources"}
      </SectionHeading>
      <SourceGroup title={other.length === 0 ? null : "On albums"} sources={albums} className="mb-2" />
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
