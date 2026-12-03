import { Facts } from "@/components/ui/record/facts";
import { NamedLines } from "@/components/ui/record/named-lines";
import { ListSection } from "@/components/ui/list/list-section";
import { UNCOUNTED_SHOWS } from "@/components/ui/list/list-view";
import { RecordName } from "@/components/ui/list/record-name";
import { ShowLine } from "@/components/ui/list/show-date";
import type { PublicPersonPage } from "@/lib/data/public/band-types";
import { certaintyWords, membershipText, publicDate, showSpanText } from "@/lib/data/wording";

/** The facts about the person: instruments, and the first and last show. */
export function PersonFacts({ person }: { person: PublicPersonPage }) {
  const facts: [string, string][] = [];
  if (person.instruments.length > 0) facts.push(["Instruments", person.instruments.join(", ")]);
  if (person.first && person.last) facts.push(["Shows from", showSpanText(publicDate(person.first.date).text, publicDate(person.last.date).text)]);
  if (facts.length === 0) return null;
  return <Facts id="about-person" title="About this person" facts={facts} />;
}

/** The bands the person was in, with the dates, the instruments and whether they sing. */
export function PersonBands({ person }: { person: PublicPersonPage }) {
  return (
    <NamedLines
      id="person-bands"
      title="Bands"
      lines={person.bands.map((entry) => ({
        key: entry.id,
        name: <RecordName kind="Band" name={entry.band.name} slug={entry.band.slug} />,
        facts: [membershipText(entry.date), entry.instruments.join(", "), entry.sings ? "sings" : ""],
      }))}
    />
  );
}

/** Every counted show the person played at, with the part they had (member or guest), in date order. */
export function PersonShows({ person }: { person: PublicPersonPage }) {
  return (
    <ListSection
      id="shows-section"
      title="Shows"
      record={{ kind: "Person", slug: person.slug }}
      total={person.totalShows}
      empty="The archive records no show with this person yet."
      intro={`${person.totalShows} ${person.totalShows === 1 ? "show" : "shows"}: ${person.asMember} as a member of a band, ${person.asGuest} as a guest. They come from the band lineups and from the lineup of each show. ${UNCOUNTED_SHOWS}`}
      rows={person.shows.rows.map((row) => (
        <ShowLine
          key={row.show.id}
          show={row.show}
          details={[row.role === "guest" ? "guest" : "member", row.band?.name ?? "", row.instruments.join(", "), row.sings ? "sang" : "", certaintyWords(row.certainty)]
            .filter(Boolean)
            .join(" · ")}
        />
      ))}
      page={person.shows.page}
      pages={person.shows.pages}
      label="Pages of shows"
    />
  );
}

/** The songs the person sang, with the number of shows and the part (lead, harmony or backing). */
export function PersonSang({ person }: { person: PublicPersonPage }) {
  return (
    <NamedLines
      id="person-sang"
      title="Sang"
      note="Only the songs where the archive names the singer. Songs they sing by default are on the song pages."
      layout="inline"
      lines={person.sang.map((work) => ({
        key: work.workId,
        name: <RecordName kind="Work" name={work.title} slug={work.slug} small />,
        facts: [`${work.shows === 1 ? "1 show" : `${work.shows} shows`}`, work.roles.join(", ")],
      }))}
    />
  );
}

/** The credits of the person: the works they wrote or helped write, as credited or as attributed. */
export function PersonCredits({ person }: { person: PublicPersonPage }) {
  return (
    <NamedLines
      id="person-credits"
      title="Credits"
      layout="inline"
      lines={person.credits.map((credit) => ({
        key: credit.id,
        name: <RecordName kind="Work" name={credit.work.title} slug={credit.work.slug} small />,
        facts: [credit.role, credit.kind === "ATTRIBUTED" ? "attributed" : "as credited", certaintyWords(credit.certainty)],
      }))}
    />
  );
}
