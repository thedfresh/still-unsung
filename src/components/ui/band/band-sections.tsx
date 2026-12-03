import type { PublicBandMember, PublicBandPage } from "@/lib/data/public/band-types";
import { certaintyWords, membershipText, publicDate, showSpanText } from "@/lib/data/wording";
import { ListSection } from "@/components/ui/list/list-section";
import { UNCOUNTED_SHOWS } from "@/components/ui/list/list-view";
import { RecordName } from "@/components/ui/list/record-name";
import { ShowLine } from "@/components/ui/list/show-date";
import { Facts } from "@/components/ui/record/facts";
import { NamedLines } from "@/components/ui/record/named-lines";
import { HEADING } from "@/components/ui/styles";

/** The facts about the band: its kind, the members and the first and last show. */
export function BandFacts({ band }: { band: PublicBandPage }) {
  const facts: [string, string][] = [["Kind", band.isHunterBand ? "One of Hunter's own bands" : "A band he sat in with"]];
  if (band.first && band.last) facts.push(["Shows from", showSpanText(publicDate(band.first.date).text, publicDate(band.last.date).text)]);
  return <Facts id="about-band" title="About the band" facts={facts} />;
}

/** The members with their dates, instruments and whether they sing. */
export function BandMembers({ members }: { members: PublicBandMember[] }) {
  return (
    <NamedLines
      id="band-members"
      title="Members"
      lines={members.map((member) => ({
        key: member.id,
        name: <RecordName kind="Person" name={member.person.name} slug={member.person.slug} />,
        facts: [membershipText(member.date), member.instruments.join(", "), member.sings ? "sings" : "", certaintyWords(member.certainty)],
      }))}
    />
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
          const doubt = certaintyWords(work.certainty);
          return (
            <li key={work.id}>
              <RecordName kind="Work" name={work.title} slug={work.slug} small />
              {doubt && <span className="text-small text-body"> ({doubt})</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Every counted show of the band, one line each, in date order. */
export function BandShows({ band }: { band: PublicBandPage }) {
  return (
    <ListSection
      id="shows-section"
      title="Shows"
      record={{ kind: "Band", slug: band.slug }}
      total={band.totalShows}
      empty="The archive records no show by this band yet."
      intro={`${band.totalShows} ${band.totalShows === 1 ? "show" : "shows"} by ${band.name}. ${UNCOUNTED_SHOWS}`}
      rows={band.shows.rows.map(({ show, billedAs }) => (
        <ShowLine key={show.id} show={show} extra={billedAs && <span className="text-small italic text-body">billed as {billedAs}</span>} />
      ))}
      page={band.shows.page}
      pages={band.shows.pages}
      label="Pages of shows"
    />
  );
}
