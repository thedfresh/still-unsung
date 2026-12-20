import type { Metadata } from "next";
import { Suspense } from "react";
import { PLACES_ARTICLE_CLASS, PlaceList, PlacesHeader, placesPageMetadata } from "@/components/ui/place/places-page";
import { parseQuery } from "@/lib/lists/query";
import { placeListParamsSchema } from "@/lib/validation/place-list";

/** The place list's metadata (`placesPageMetadata`): a search is not indexed. */
export async function generateMetadata({ searchParams }: PageProps<"/places">): Promise<Metadata> {
  return placesPageMetadata(parseQuery(placeListParamsSchema, await searchParams));
}

/** The list reads at request time, like every list page; the browser reads the search and the sort. */
async function PlaceListAtRequest({ searchParams }: Pick<PageProps<"/places">, "searchParams">) {
  await searchParams;
  return <PlaceList />;
}

/** The place list (A4.1, HSA-253). The page itself is in `places-page`, which the plain public server draws too (HSA-610). */
export default function PlacesRoute({ searchParams }: PageProps<"/places">) {
  return (
    <article className={PLACES_ARTICLE_CLASS}>
      <PlacesHeader />
      <Suspense fallback={<p>Loading…</p>}>
        <PlaceListAtRequest searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
