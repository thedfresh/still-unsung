import { notFound } from "next/navigation";
import { PersonBands, PersonCredits, PersonInstruments, PersonSang, PersonShows, PersonTiles } from "@/components/ui/person/person-sections";
import { RecordNotes } from "@/components/ui/record-notes";
import { BillSection } from "@/components/ui/record/bill-section";
import { RecordPage, SideBySide, recordMetadata, recordRoute } from "@/components/ui/record/record-page";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicPersonPage } from "@/lib/data/public/person";
import type { PublicPersonPage } from "@/lib/data/public/band-types";
import { personSummary, publicDate } from "@/lib/data/wording";
import { personJsonLd } from "@/lib/json-ld";
import { listPage } from "@/lib/lists/query";

type Props = PageProps<"/people/[slug]">;

/** The person and one page of their shows. The metadata and the page read it with the same arguments, so once. */
async function readPerson({ params, searchParams }: Props) {
  return getPublicPersonPage((await params).slug, await listPage(searchParams));
}

/** The page's summary: under the header, and the description of its metadata. */
function summaryOf(person: PublicPersonPage): string {
  return personSummary({
    name: person.name,
    instruments: person.instruments,
    asMember: person.asMember,
    asGuest: person.asGuest,
    totalShows: person.totalShows,
    notCounted: person.listedShows - person.totalShows,
    first: person.first ? publicDate(person.first.date).text : null,
    last: person.last ? publicDate(person.last.date).text : null,
  });
}

export async function generateMetadata(props: Props) {
  const person = await readPerson(props);
  return recordMetadata("Person", person && { name: person.name, slug: person.slug, summary: summaryOf(person) });
}

/**
 * The person page (A5.4, HSA-254). `src/proxy.ts` gives an unknown or private slug a real 404
 * before the page renders. A person has no band theme of their own, so the page uses Robert
 * Hunter's. The page text (item 144) shows at the top. The email is never read. Round 3 (HSA-388):
 * the instruments under the name, the fact tiles, then the appearances table and the public notes.
 */
async function PersonPage(props: Props) {
  const person = await readPerson(props);
  if (!person) notFound();
  const summary = summaryOf(person);
  return (
    <RecordPage
      kind="Person"
      record={person}
      name={person.name}
      summary={summary}
      jsonLd={(url) => personJsonLd(person, url)}
      theme={bandThemeClass({ slug: "robert-hunter" })}
      about="the person"
      header={<PersonInstruments person={person} />}
      facts={<PersonTiles person={person} />}
    >
      <PersonShows person={person} />
      <RecordNotes notes={person.notes} id="person-notes" />
      <SideBySide>
        <PersonBands person={person} />
        <PersonSang person={person} />
      </SideBySide>
      <PersonCredits person={person} />
      <BillSection bill={person.bill} id="person-bill" />
    </RecordPage>
  );
}

export default recordRoute(PersonPage);
