import type { PublicBandMember, PublicBandPage } from "@/lib/data/public/band-types";
import type { ListedShows } from "@/lib/data/public/card-types";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { isHunterSolo, publicCertaintyWords, membershipText } from "@/lib/data/wording";
import { ShowLine } from "@/components/ui/list/show-date";
import { showListTiles } from "@/components/ui/list/list-facts";
import { RecordName } from "@/components/ui/list/record-name";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { SectionHeading } from "@/components/ui/section-heading";
import { listFacts } from "@/lib/shows/show-filters";

/**
 * The band's key facts (HSA-675; drawing `Comfort`): its shows, setlists and shows with a recording,
 * and its years, by the show list's own rule (`listFacts`). The page gives no member count.
 */
export function BandTiles({ shows: { flags, span } }: { shows: Pick<ListedShows, "flags" | "span"> }) {
  return <FactTiles tiles={showListTiles(listFacts(flags), span)} />;
}

/**
 * The members as a block in columns (HSA-675; drawings `Comfort`, `HunterMeltonBand`): three on a
 * wide screen, two on a phone. Each is the name, then the instruments and whether the member sings,
 * then the dates of the membership: after a dot on a wide screen, on their own line on a phone.
 */
export function BandMembers({ members }: { members: PublicBandMember[] }) {
  if (members.length === 0) return null;
  return (
    <section aria-labelledby="band-members" className="w-full">
      <SectionHeading id="band-members" look="band">
        Members
      </SectionHeading>
      <ul role="list" className="grid grid-cols-2 gap-x-8 gap-y-2.5 md:grid-cols-3">
        {members.map((member) => {
          const plays = [member.instruments.join(", "), member.sings ? "sings" : ""].filter(Boolean).join(" · ");
          const dates = membershipText(member.date);
          return (
            <li key={member.id} className="flex min-w-0 flex-col">
              <RecordName kind="Person" name={member.person.name} slug={member.person.slug} />
              <span className="text-small text-body">
                {plays}
                {plays && dates && <span className="max-md:hidden"> · </span>}
                <span className="max-md:block">
                  {dates}
                  <UncertainMark doubt={publicCertaintyWords(member.certainty)} />
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The shows of another band where this band played a set only. They do not count in the band's totals (HSA-425). */
export function BandSetOnlyShows({ band }: { band: PublicBandPage }) {
  if (band.setOnlyShows.length === 0) return null;
  return (
    <section aria-labelledby="band-set-only" className="flex flex-col gap-2">
      <SectionHeading id="band-set-only" look="band">
        Also played a set at
      </SectionHeading>
      <p>{isHunterSolo(band) ? "He played a set of his own at these shows of another band." : "These shows belong to another band."} They do not count in the totals above.</p>
      <ul role="list">
        {band.setOnlyShows.map((show) => (
          <ShowLine key={show.id} show={show} />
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
      <SectionHeading id="band-works" look="band">
        Written for {band.name}
      </SectionHeading>
      <ul role="list" className="flex flex-col gap-1">
        {band.worksWrittenFor.map((work) => {
          const doubt = publicCertaintyWords(work.certainty);
          return (
            <li key={work.id}>
              <RecordName kind="Work" name={work.title} slug={work.slug} small />
              <UncertainMark doubt={doubt} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
