import { PlaceArticle, placePageMetadata } from "@/components/ui/place/place-page";
import { PLACES_ARTICLE_CLASS, PlaceList, placesPageMetadata } from "@/components/ui/place/places-page";
import { getPublicPlacePage } from "@/lib/data/public/place";
import type { PublicPlacePage } from "@/lib/data/public/place-types";
import { paramsOf, parseQuery } from "@/lib/lists/query";
import { placeListParamsSchema } from "@/lib/validation/place-list";
import type { PageRoute } from "@/public-server/pages";
import { recordPageRoute } from "@/public-server/record-route";
import { RECORD_BAR_KEYS } from "@/lib/shows/record-bars";

/** The query keys the place list reads: its search, its sort and its four pills. */
const PLACE_LIST_KEYS: readonly string[] = Object.keys(placeListParamsSchema.shape);

/**
 * The place list on the plain server (HSA-610): `/places`, drawn as the Next.js route draws it, for
 * every query the list reads. An address with another key (`page`, a tracking key) goes to Next.js.
 */
export const PLACES_ROUTE: PageRoute = {
  pattern: /^\/places$/,
  async load(_match, url) {
    if ([...url.searchParams.keys()].some((key) => !PLACE_LIST_KEYS.includes(key))) return null;
    const query = parseQuery(placeListParamsSchema, paramsOf(url.searchParams));
    return {
      metadata: await placesPageMetadata(query),
      body: (
        <article className={PLACES_ARTICLE_CLASS}>
          <PlaceList query={query} />
        </article>
      ),
    };
  },
};

/**
 * The place page on the plain server (HSA-610): `PlaceArticle`, for a public place at its own
 * address. It reads the tab (`view`) and the filters of its filter row (HSA-676); its shows have no sort.
 */
export const PLACE_ROUTE: PageRoute = recordPageRoute<PublicPlacePage>({
  kind: "Place",
  read: getPublicPlacePage,
  metadata: placePageMetadata,
  Page: ({ record, query }) => <PlaceArticle place={record} params={paramsOf(query)} />,
  reads: RECORD_BAR_KEYS,
});
