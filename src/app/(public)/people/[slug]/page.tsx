import { notFound } from "next/navigation";
import { PersonBands, PersonCredits, PersonFacts, PersonSang, PersonShows } from "@/components/ui/person/person-sections";
import { RecordNotes } from "@/components/ui/record-notes";
import { BillSection } from "@/components/ui/record/bill-section";
import { RecordPage, SideBySide, recordMetadata, recordRoute } from "@/components/ui/record/record-page";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { personSummary, publicDate } from "@/lib/data/wording";
import { personJsonLd } from "@/lib/json-ld";
import { listPage } from "@/lib/lists/query";

type Props = PageProps<"/people/[slug]">;

/** The person and one page of their shows. The metadata and the page read it with the same arguments, so once. */
async function readPerson({ params, searchParams }: Props) {
  return getPublicPersonPage((await params).slug, await listPage(searchParams));
}

export async function generateMetadata(props: Props) {
  return recordMetadata("Person", await readPerson(props));
}

/**
 * The person page (A5.4, HSA-254). `src/proxy.ts` gives an unknown or private slug a real 404
 * before the page renders. A person has no band theme of their own, so the page uses Robert
 * Hunter's. The page text (item 144) has no field yet. The email is never read.
 */
async function PersonPage(props: Props) {
  const person = await readPerson(props);
  if (!person) notFound();
  const summary = personSummary({
    name: person.name,
    instruments: person.instruments,
    asMember: person.asMember,
    asGuest: person.asGuest,
    totalShows: person.totalShows,
    first: person.first ? publicDate(person.first.date).text : null,
    last: person.last ? publicDate(person.last.date).text : null,
  });
  return (
    <RecordPage
      kind="Person"
      record={person}
      name={person.name}
      label="Person"
      summary={summary}
      jsonLd={(url) => personJsonLd(person, url)}
      theme={bandThemeClass({ slug: "robert-hunter" })}
      about="the person"
    >
      <SideBySide>
        <PersonFacts person={person} />
        <PersonBands person={person} />
      </SideBySide>
      <PersonSang person={person} />
      <PersonCredits person={person} />
      <BillSection bill={person.bill} id="person-bill" />
      <RecordNotes notes={person.notes} id="person-notes" />
      <PersonShows person={person} />
    </RecordPage>
  );
}

export default recordRoute(PersonPage);
