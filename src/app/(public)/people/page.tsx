import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { PersonListForm, PersonListView } from "@/components/ui/person/person-list-view";
import { listPublicPeople } from "@/lib/data/public/person-list";
import { bandThemeClass } from "@/lib/band-theme";
import { isPlainList } from "@/lib/lists/address";
import { parseQuery } from "@/lib/lists/query";
import { PEOPLE_LIST } from "@/lib/people/person-list";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { personListParamsSchema } from "@/lib/validation/people-list";

/**
 * The people list (A5.3, HSA-254). Every view carries a canonical link to the plain `/people`. A
 * search is not indexed (SEO rules: "List and browse pages").
 */
export async function generateMetadata({ searchParams }: PageProps<"/people">): Promise<Metadata> {
  const query = parseQuery(personListParamsSchema, await searchParams);
  return {
    title: `People – ${SITE_NAME}`,
    description: "The musicians and other people in the archive, with their instruments, their bands and the number of shows.",
    alternates: { canonical: `${siteOriginFromHeaders(await headers())}/people` },
    ...(isPlainList(PEOPLE_LIST, query) ? {} : { robots: { index: false, follow: true } }),
  };
}

/** The list reads at request time: it reads the query string, and the build has no database. */
async function PeopleList({ searchParams }: Pick<PageProps<"/people">, "searchParams">) {
  const query = parseQuery(personListParamsSchema, await searchParams);
  const list = await listPublicPeople(query);
  return (
    <>
      <PersonListForm query={query} />
      <PersonListView query={query} list={list} />
    </>
  );
}

export default function PeopleRoute({ searchParams }: PageProps<"/people">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">People</h1>
      <p className="text-body">
        The musicians in the archive, and the other people it names. Open a person to see the bands, the shows and the songs.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <PeopleList searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
