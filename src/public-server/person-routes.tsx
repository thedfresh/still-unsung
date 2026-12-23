import { PersonArticle, personPageMetadata } from "@/components/ui/person/person-page";
import { getPublicPersonPage } from "@/lib/data/public/person";
import type { PublicPersonPage } from "@/lib/data/public/band-types";
import type { PageRoute } from "@/public-server/pages";
import { recordPageRoute } from "@/public-server/record-route";

/** The person page on the plain server (HSA-611): `PersonArticle`, for a public person at their own address. */
export const PERSON_ROUTE: PageRoute = recordPageRoute<PublicPersonPage>({
  kind: "Person",
  read: getPublicPersonPage,
  metadata: personPageMetadata,
  Page: ({ record }) => <PersonArticle person={record} />,
});
