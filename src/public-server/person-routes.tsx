import { PEOPLE_ARTICLE_CLASS, PeopleHeader, PeopleList, peoplePageMetadata } from "@/components/ui/person/people-page";
import { PersonArticle, personPageMetadata } from "@/components/ui/person/person-page";
import { getPublicPersonPage } from "@/lib/data/public/person";
import type { PublicPersonPage } from "@/lib/data/public/band-types";
import { paramsOf, parseQuery } from "@/lib/lists/query";
import { personListParamsSchema } from "@/lib/validation/people-list";
import type { PageRoute } from "@/public-server/pages";
import { recordPageRoute } from "@/public-server/record-route";

/** The query keys the people list reads: its search, group, sort and page. */
const PEOPLE_LIST_KEYS: readonly string[] = Object.keys(personListParamsSchema.shape);

/**
 * The people list on the plain server (HSA-611): `/people`, drawn as the Next.js route draws it,
 * for every query the list reads. An address with another key (a tracking key) goes to Next.js.
 */
export const PEOPLE_ROUTE: PageRoute = {
  pattern: /^\/people$/,
  async load(_match, url) {
    if ([...url.searchParams.keys()].some((key) => !PEOPLE_LIST_KEYS.includes(key))) return null;
    const query = parseQuery(personListParamsSchema, paramsOf(url.searchParams));
    return {
      metadata: await peoplePageMetadata(query),
      body: (
        <article className={PEOPLE_ARTICLE_CLASS}>
          <PeopleHeader />
          <PeopleList query={query} />
        </article>
      ),
    };
  },
};

/** The person page on the plain server (HSA-611): `PersonArticle`, for a public person at their own address. */
export const PERSON_ROUTE: PageRoute = recordPageRoute<PublicPersonPage>({
  kind: "Person",
  read: getPublicPersonPage,
  metadata: personPageMetadata,
  Page: ({ record }) => <PersonArticle person={record} />,
});
