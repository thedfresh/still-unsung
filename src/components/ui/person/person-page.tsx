import type { Metadata } from "next";
import { PersonBands, PersonCredits, PersonInstruments, PersonSang, PersonShows, PersonTiles } from "@/components/ui/person/person-sections";
import { RecordNotes } from "@/components/ui/record-notes";
import { BillSection } from "@/components/ui/record/bill-section";
import { RecordPage, SideBySide, recordMetadata } from "@/components/ui/record/record-page";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicPersonPage } from "@/lib/data/public/band-types";
import Link from "next/link";
import { QUIET_LINK } from "@/components/ui/styles";
import { HUNTER_BAND } from "@/lib/data/addresses/slugs";
import { HUNTER_SOLO_WORDS, isHunterPerson, personSummary } from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";
import { personJsonLd } from "@/lib/json-ld";

// The person page, as one module that both servers draw (HSA-611): the Next.js route
// (`src/app/(public)/people/[slug]/page.tsx`) and the plain public server (`src/public-server/`).
// Each server reads the person; everything after that is here.

/** The description of the page's metadata and JSON-LD. The page itself does not show it (HSA-663). */
function summaryOf(person: PublicPersonPage): string {
  return personSummary({
    name: person.name,
    slug: person.slug,
    instruments: person.instruments,
    asMember: person.asMember,
    asGuest: person.asGuest,
    totalShows: person.totalShows,
    first: person.first?.date ?? null,
    last: person.last?.date ?? null,
  });
}

/** On Hunter's own page: the link to his solo page, which holds the shows under his own name. */
function SoloLink({ person }: { person: PublicPersonPage }) {
  if (!isHunterPerson(person)) return null;
  const href = publicHref("Band", HUNTER_BAND);
  return href ? (
    <p className="text-body">
      <Link href={href} className={QUIET_LINK}>
        {HUNTER_SOLO_WORDS.toSolo}
      </Link>
    </p>
  ) : null;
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
      header={
        <>
          <PersonInstruments person={person} />
          <SoloLink person={person} />
        </>
      }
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
