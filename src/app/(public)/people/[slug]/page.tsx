import { notFound } from "next/navigation";
import { PersonArticle, personPageMetadata } from "@/components/ui/person/person-page";
import { recordRoute } from "@/components/ui/record/record-page";
import { getPublicPersonPage } from "@/lib/data/public/person";

type Props = PageProps<"/people/[slug]">;

/** The person and every show of theirs. The metadata and the page read it with the same arguments, so once. */
async function readPerson({ params }: Props) {
  return getPublicPersonPage((await params).slug);
}

/** The metadata (`personPageMetadata`): every sort of the table carries a canonical link to the plain address. */
export async function generateMetadata(props: Props) {
  return personPageMetadata(await readPerson(props));
}

/**
 * The person page (A5.4, HSA-254). `src/proxy.ts` gives an unknown or private slug a real 404
 * before the page renders. The page itself is `PersonArticle`, which the plain public server draws
 * too (HSA-611).
 */
async function PersonPage(props: Props) {
  const person = await readPerson(props);
  if (!person) notFound();
  return <PersonArticle person={person} />;
}

export default recordRoute(PersonPage);
