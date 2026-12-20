import type { Metadata } from "next";
import { Suspense } from "react";
import { PEOPLE_ARTICLE_CLASS, PeopleHeader, PeopleList, peoplePageMetadata } from "@/components/ui/person/people-page";
import { parseQuery } from "@/lib/lists/query";
import { personListParamsSchema } from "@/lib/validation/people-list";

/** The people list's metadata (`peoplePageMetadata`): a search is not indexed. */
export async function generateMetadata({ searchParams }: PageProps<"/people">): Promise<Metadata> {
  return peoplePageMetadata(parseQuery(personListParamsSchema, await searchParams));
}

/** The list reads at request time: it reads the query string, and the build has no database. */
async function PeopleListAtRequest({ searchParams }: Pick<PageProps<"/people">, "searchParams">) {
  return <PeopleList query={parseQuery(personListParamsSchema, await searchParams)} />;
}

/** The people list (A5.3, HSA-254). The page itself is in `people-page`, which the plain public server draws too (HSA-611). */
export default function PeopleRoute({ searchParams }: PageProps<"/people">) {
  return (
    <article className={PEOPLE_ARTICLE_CLASS}>
      <PeopleHeader />
      <Suspense fallback={<p>Loading…</p>}>
        <PeopleListAtRequest searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
