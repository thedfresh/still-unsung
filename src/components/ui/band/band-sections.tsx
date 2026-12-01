import Link from "next/link";
import { MarkdownBody } from "@/components/ui/markdown-body";
import type { PublicBandMember, PublicBandPage } from "@/lib/data/public/band-types";
import type { PublicNote } from "@/lib/data/public/show-types";
import type { PublicShowLabel } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { certaintyWords } from "@/lib/shows/review-words";
import { placeText, publicDate } from "@/lib/shows/public-words";
import { Pager } from "../song/performances";
import { HEADING, SMALL_LINK } from "../song/song-sections";
import { PersonName } from "../person/person-list-view";

/** A show's date as a link to its page. */
export function ShowDate({ show }: { show: PublicShowLabel }) {
  const date = publicDate(show.date);
  const href = publicHref("Show", show.slug);
  const label = date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text;
  return href ? (
    <Link href={href} className={SMALL_LINK}>
      {label}
    </Link>
  ) : (
    label
  );
}

/** The dates of a membership in words, or "dates not known". */
export function membershipText(date: PublicBandMember["date"]): string {
  if (date.dateYear === null && date.dateEndYear === null && !date.dateAsWritten) return "dates not known";
  return publicDate(date).text;
}

/** The facts about the band: its kind, the members and the first and last show. */
export function BandFacts({ band }: { band: PublicBandPage }) {
  const facts: [string, string][] = [["Kind", band.isHunterBand ? "One of Hunter's own bands" : "A band he sat in with"]];
  if (band.first && band.last) {
    const first = publicDate(band.first.date).text;
    const last = publicDate(band.last.date).text;
    facts.push(["Shows from", first === last ? first : `${first} to ${last}`]);
  }
  return (
    <section aria-labelledby="about-band">
      <h2 id="about-band" className={HEADING}>
        About the band
      </h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-semibold text-ink">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The members with their dates, instruments and whether they sing. */
export function BandMembers({ members }: { members: PublicBandMember[] }) {
  if (members.length === 0) return null;
  return (
    <section aria-labelledby="band-members">
      <h2 id="band-members" className={HEADING}>
        Members
      </h2>
      <ul role="list" className="flex flex-col">
        {members.map((member) => (
          <li key={member.id} className="flex flex-col border-b border-line py-1.5">
            <span className="font-medium text-ink">
              <PersonName person={member.person} />
            </span>
            <span className="text-small text-body">
              {[membershipText(member.date), member.instruments.join(", "), member.sings ? "sings" : "", certaintyWords(member.certainty)]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The works written for the band (item 55), with the certainty of the claim. */
export function BandWorks({ band }: { band: PublicBandPage }) {
  if (band.worksWrittenFor.length === 0) return null;
  return (
    <section aria-labelledby="band-works">
      <h2 id="band-works" className={HEADING}>
        Written for {band.name}
      </h2>
      <ul role="list" className="flex flex-col gap-1">
        {band.worksWrittenFor.map((work) => {
          const href = publicHref("Work", work.slug);
          const doubt = certaintyWords(work.certainty);
          return (
            <li key={work.id}>
              {href ? (
                <Link href={href} className={SMALL_LINK}>
                  {work.title}
                </Link>
              ) : (
                work.title
              )}
              {doubt && <span className="text-small text-body"> ({doubt})</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Every counted show of the band, one line each, in date order. */
export function BandShows({ band, pageHref }: { band: PublicBandPage; pageHref: (page: number) => string }) {
  return (
    <section aria-labelledby="band-shows" id="shows-section" className="flex flex-col gap-2">
      <h2 id="band-shows" className={HEADING}>
        Shows
      </h2>
      {band.totalShows === 0 ? (
        <p className="italic text-body">The archive records no show by this band yet.</p>
      ) : (
        <>
          <p className="text-small text-body">
            {band.totalShows} {band.totalShows === 1 ? "show" : "shows"} by {band.name}. Spurious and canceled shows and studio dates are not
            counted. The counts are provisional: some counting rules are still open.
          </p>
          <ol role="list">
            {band.shows.rows.map(({ show, billedAs }) => {
              const place = placeText(show.placeName, show.placeCertainty);
              return (
                <li key={show.id} className="flex flex-wrap items-baseline gap-x-2 border-b border-line py-2">
                  <span className="font-medium text-ink">
                    <ShowDate show={show} />
                  </span>
                  {place && <span className="text-body">{place}</span>}
                  {billedAs && <span className="text-small italic text-body">billed as {billedAs}</span>}
                </li>
              );
            })}
          </ol>
          <Pager page={band.shows.page} pages={band.shows.pages} href={pageHref} label="Pages of shows" />
        </>
      )}
    </section>
  );
}

/** The public notes on a band or a person. */
export function RecordNotes({ notes, id }: { notes: PublicNote[]; id: string }) {
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={HEADING}>
        Notes
      </h2>
      <div className="flex flex-col gap-3">
        {notes.map((note) => (
          <MarkdownBody key={note.id} source={note.body} />
        ))}
      </div>
    </section>
  );
}
