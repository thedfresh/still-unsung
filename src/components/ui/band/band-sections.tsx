import type { PublicBandMember, PublicBandPage } from "@/lib/data/public/band-types";
import { RECORD_FACT_LABELS, listedShowsLead, notCountedNote, publicCertaintyWords, membershipText, showsText, yearSpanText } from "@/lib/data/wording";
import { ShowLine } from "@/components/ui/list/show-date";
import { ListSection } from "@/components/ui/list/list-section";
import { UNCOUNTED_SHOWS } from "@/components/ui/list/list-view";
import { RecordName } from "@/components/ui/list/record-name";
import { FactTiles, type FactTile } from "@/components/ui/record/fact-tiles";
import { NamedLines } from "@/components/ui/record/named-lines";
import { ShowsByYear } from "@/components/ui/cards/shows-by-year";
import { HEADING } from "@/components/ui/styles";

/**
 * The band's stat tiles: the counted shows (counting module), the years active from the first
 * and last show, and the people in its lineup.
 */
export function BandTiles({ band }: { band: PublicBandPage }) {
  const tiles: FactTile[] = [{ label: RECORD_FACT_LABELS.shows, value: showsText(band.totalShows), note: notCountedNote(band.totalShows, band.listedShows) }];
  const years = yearSpanText(band.first?.date.dateYear ?? null, band.last?.date.dateYear ?? null);
  if (years) tiles.push({ label: RECORD_FACT_LABELS.yearsActive, value: years });
  if (band.memberCount > 0) tiles.push({ label: RECORD_FACT_LABELS.members, value: String(band.memberCount) });
  return <FactTiles tiles={tiles} />;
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
        facts: [membershipText(member.date), member.instruments.join(", "), member.sings ? "sings" : "", publicCertaintyWords(member.certainty)],
      }))}
    />
  );
}

/** The shows of another band where this band played a set only. They do not count in the band's totals (HSA-425). */
export function BandSetOnlyShows({ band }: { band: PublicBandPage }) {
  if (band.setOnlyShows.length === 0) return null;
  return (
    <section aria-labelledby="band-set-only" className="flex flex-col gap-2">
      <h2 id="band-set-only" className={HEADING}>
        Also played a set at
      </h2>
      <p>These shows belong to another band. They do not count in the totals above.</p>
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
      <h2 id="band-works" className={HEADING}>
        Written for {band.name}
      </h2>
      <ul role="list" className="flex flex-col gap-1">
        {band.worksWrittenFor.map((work) => {
          const doubt = publicCertaintyWords(work.certainty);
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

/**
 * Every listed show of the band (item 189), in date order, grouped by year: the year list's cards
 * (`TimelineCard`), each year heading a link to that year's page.
 */
export function BandShows({ band }: { band: PublicBandPage }) {
  return (
    <ListSection
      id="shows-section"
      title="Shows"
      record={{ kind: "Band", slug: band.slug }}
      total={band.listedShows}
      empty="The archive records no show by this band yet."
      intro={`${listedShowsLead(band.totalShows, band.listedShows, `by ${band.name}`)} ${UNCOUNTED_SHOWS}`}
      table={<ShowsByYear cards={band.shows.rows} />}
      page={band.shows.page}
      pages={band.shows.pages}
      label="Pages of shows"
    />
  );
}
