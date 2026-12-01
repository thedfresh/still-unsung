import Link from "next/link";
import type { PublicPersonPage, PublicPersonShow } from "@/lib/data/public/band-types";
import { publicHref } from "@/lib/record-links";
import { certaintyWords } from "@/lib/shows/review-words";
import { placeText, publicDate } from "@/lib/shows/public-words";
import { BandName } from "../band/band-list-view";
import { membershipText, ShowDate } from "../band/band-sections";
import { Pager } from "../song/performances";
import { HEADING, SMALL_LINK } from "../song/song-sections";

/** The facts about the person: instruments, and the first and last show. */
export function PersonFacts({ person }: { person: PublicPersonPage }) {
  const facts: [string, string][] = [];
  if (person.instruments.length > 0) facts.push(["Instruments", person.instruments.join(", ")]);
  if (person.first && person.last) {
    const first = publicDate(person.first.date).text;
    const last = publicDate(person.last.date).text;
    facts.push(["Shows from", first === last ? first : `${first} to ${last}`]);
  }
  if (facts.length === 0) return null;
  return (
    <section aria-labelledby="about-person">
      <h2 id="about-person" className={HEADING}>
        About this person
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

/** The bands the person was in, with the dates, the instruments and whether they sing. */
export function PersonBands({ person }: { person: PublicPersonPage }) {
  if (person.bands.length === 0) return null;
  return (
    <section aria-labelledby="person-bands">
      <h2 id="person-bands" className={HEADING}>
        Bands
      </h2>
      <ul role="list" className="flex flex-col">
        {person.bands.map((entry) => (
          <li key={entry.id} className="flex flex-col border-b border-line py-1.5">
            <span className="font-medium text-ink">
              <BandName band={entry.band} />
            </span>
            <span className="text-small text-body">
              {[membershipText(entry.date), entry.instruments.join(", "), entry.sings ? "sings" : ""].filter(Boolean).join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ShowRow({ row }: { row: PublicPersonShow }) {
  const place = placeText(row.show.placeName, row.show.placeCertainty);
  const doubt = certaintyWords(row.certainty);
  const what = [row.role === "guest" ? "guest" : "member", row.band?.name ?? "", row.instruments.join(", "), row.sings ? "sang" : "", doubt]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-2">
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-medium text-ink">
          <ShowDate show={row.show} />
        </span>
        {place && <span className="text-body">{place}</span>}
      </span>
      <span className="text-small text-body">{what}</span>
    </li>
  );
}

/** Every counted show the person played at, with the part they had (member or guest), in date order. */
export function PersonShows({ person, pageHref }: { person: PublicPersonPage; pageHref: (page: number) => string }) {
  return (
    <section aria-labelledby="person-shows" id="shows-section" className="flex flex-col gap-2">
      <h2 id="person-shows" className={HEADING}>
        Shows
      </h2>
      {person.totalShows === 0 ? (
        <p className="italic text-body">The archive records no show with this person yet.</p>
      ) : (
        <>
          <p className="text-small text-body">
            {person.totalShows} {person.totalShows === 1 ? "show" : "shows"}: {person.asMember} as a member of a band, {person.asGuest} as a
            guest. They come from the band lineups and from the lineup of each show. Spurious and canceled shows and studio dates are not
            counted. The counts are provisional: some counting rules are still open.
          </p>
          <ol role="list">
            {person.shows.rows.map((row) => (
              <ShowRow key={row.show.id} row={row} />
            ))}
          </ol>
          <Pager page={person.shows.page} pages={person.shows.pages} href={pageHref} label="Pages of shows" />
        </>
      )}
    </section>
  );
}

/** The songs the person sang, with the number of shows and the part (lead, harmony or backing). */
export function PersonSang({ person }: { person: PublicPersonPage }) {
  if (person.sang.length === 0) return null;
  return (
    <section aria-labelledby="person-sang">
      <h2 id="person-sang" className={HEADING}>
        Sang
      </h2>
      <p className="mb-2 text-small text-body">Only the songs where the archive names the singer. Songs they sing by default are on the song pages.</p>
      <ul role="list" className="flex flex-col">
        {person.sang.map((work) => {
          const href = publicHref("Work", work.slug);
          return (
            <li key={work.workId} className="flex flex-wrap items-baseline gap-x-2 border-b border-line py-1.5">
              {href ? (
                <Link href={href} className={SMALL_LINK}>
                  {work.title}
                </Link>
              ) : (
                <span>{work.title}</span>
              )}
              <span className="text-small text-body">
                {work.shows === 1 ? "1 show" : `${work.shows} shows`} · {work.roles.join(", ")}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The credits of the person: the works they wrote or helped write, as credited or as attributed. */
export function PersonCredits({ person }: { person: PublicPersonPage }) {
  if (person.credits.length === 0) return null;
  return (
    <section aria-labelledby="person-credits">
      <h2 id="person-credits" className={HEADING}>
        Credits
      </h2>
      <ul role="list" className="flex flex-col">
        {person.credits.map((credit) => {
          const href = publicHref("Work", credit.work.slug);
          const doubt = certaintyWords(credit.certainty);
          return (
            <li key={credit.id} className="flex flex-wrap items-baseline gap-x-2 border-b border-line py-1.5">
              {href ? (
                <Link href={href} className={SMALL_LINK}>
                  {credit.work.title}
                </Link>
              ) : (
                <span>{credit.work.title}</span>
              )}
              <span className="text-small text-body">
                {[credit.role, credit.kind === "ATTRIBUTED" ? "attributed" : "as credited", doubt].filter(Boolean).join(" · ")}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
