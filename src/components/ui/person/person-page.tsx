import type { Metadata } from "next";
import { PersonBands, PersonCredits, PersonInstruments, PersonSang, PersonShows, PersonTiles } from "@/components/ui/person/person-sections";
import { RecordNotes } from "@/components/ui/record-notes";
import { BillSection } from "@/components/ui/record/bill-section";
import { RecordPage, SideBySide, recordMetadata } from "@/components/ui/record/record-page";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicPersonPage } from "@/lib/data/public/band-types";
import { personSummary, publicDate } from "@/lib/data/wording";
import { personJsonLd } from "@/lib/json-ld";

// The person page, as one module that both servers draw (HSA-611): the Next.js route
// (`src/app/(public)/people/[slug]/page.tsx`) and the plain public server (`src/public-server/`).
// Each server reads the person; everything after that is here.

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

/** The page's metadata: every sort of the shows table carries a canonical link to the plain address. */
export function personPageMetadata(person: PublicPersonPage | null): Promise<Metadata> {
  return recordMetadata("Person", person && { name: person.name, slug: person.slug, summary: summaryOf(person) });
}

/**
 * The page of one person (A5.4, HSA-254). A person has no band theme of their own, so the page
 * uses Robert Hunter's. The page text (item 144) shows at the top. The email is never read. Round
 * 3 (HSA-388): the instruments under the name, the fact tiles, then the appearances table and the
 * public notes.
 */
export function PersonArticle({ person }: { person: PublicPersonPage }) {
  return (
    <RecordPage
      kind="Person"
      record={person}
      name={person.name}
      summary={summaryOf(person)}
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
