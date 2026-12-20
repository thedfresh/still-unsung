import type { Metadata } from "next";
import { island } from "@/components/ui/island";
import { PersonListForm } from "@/components/ui/person/person-list-form";
import { PersonListView } from "@/components/ui/person/person-list-view";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicPeople } from "@/lib/data/public/person-list";
import { isPlainList } from "@/lib/lists/address";
import { PEOPLE_LIST } from "@/lib/people/person-list";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import type { PersonListQuery } from "@/lib/validation/people-list";

// The people list page, as one module that both servers draw (HSA-611): the Next.js route
// (`src/app/(public)/people/page.tsx`) and the plain public server (`src/public-server/`). Each
// server reads the query; everything after that is here.

/** The list's form: an island on the plain public server (HSA-611), so it applies each change as you make it. */
const ListForm = island("person-list-form", PersonListForm);

/** The class of the page's `<article>`. */
export const PEOPLE_ARTICLE_CLASS = `${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`;

/**
 * The people list's metadata (A5.3, HSA-254). Every view carries a canonical link to the plain
 * `/people`. A search is not indexed (SEO rules: "List and browse pages").
 */
export function peoplePageMetadata(query: PersonListQuery): Promise<Metadata> {
  return pageMetadata({
    title: `People – ${SITE_NAME}`,
    description: "The musicians and other people in the archive, with their instruments, their bands and the number of shows.",
    path: PEOPLE_LIST.path,
    index: isPlainList(PEOPLE_LIST, query),
  });
}

/** The page's heading and its first line, above the list. */
export function PeopleHeader() {
  return (
    <>
      <h1 className="text-section font-semibold text-ink">People</h1>
      <p className="text-body">The musicians in the archive, and the other people it names. Open a person to see the bands, the shows and the songs.</p>
    </>
  );
}

/** The form and the list, read at request time: the list reads the query, and the build has no database. */
export async function PeopleList({ query }: { query: PersonListQuery }) {
  const list = await listPublicPeople(query);
  return (
    <>
      <ListForm query={query} />
      <PersonListView query={query} list={list} />
    </>
  );
}
