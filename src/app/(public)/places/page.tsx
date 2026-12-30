import type { Metadata } from "next";
import { Resolved, StreamedArticle, StreamedPart } from "@/components/ui/page-loading";
import { PLACES_ARTICLE_CLASS, PlaceFacts, PlaceListBody, PlacesHeader, placesPageMetadata, readPlaceList } from "@/components/ui/place/places-page";
import { parseQuery } from "@/lib/lists/query";
import { placeListParamsSchema } from "@/lib/validation/place-list";

/** The place list's metadata (`placesPageMetadata`): a search is not indexed. */
export async function generateMetadata({ searchParams }: PageProps<"/places">): Promise<Metadata> {
  return placesPageMetadata(parseQuery(placeListParamsSchema, await searchParams));
}

/**
 * The place list (A4.1, HSA-253). The page itself is in `places-page`, which the plain public
 * server draws too (HSA-610). The list reads at request time, like every list page; the browser
 * reads the search and the sort. The header and its title are in the shell (HSA-670); its key
 * facts and the list stream, from one read.
 */
export default function PlacesRoute({ searchParams }: PageProps<"/places">) {
  const list = searchParams.then(() => readPlaceList());
  return (
    <StreamedArticle className={PLACES_ARTICLE_CLASS} hero={<PlacesHeader facts={<StreamedPart value={list} render={(one) => <PlaceFacts list={one} />} />} />}>
      <Resolved value={list} render={(one) => <PlaceListBody list={one} />} />
    </StreamedArticle>
  );
}
