import type { Metadata } from "next";
import { RecordListJsonLd } from "@/components/ui/json-ld-blocks";
import { PAGE_TITLE } from "@/components/ui/styles";
import { PlaceListView } from "@/components/ui/place/place-list-view";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicPlaces } from "@/lib/data/public/place-list";
import { placeTotalsText } from "@/lib/data/wording";
import { isPlainList } from "@/lib/lists/address";
import { parseQuery } from "@/lib/lists/query";
import { PLACES_LIST } from "@/lib/places/place-list";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import { placeListParamsSchema, type PlaceListQuery } from "@/lib/validation/place-list";

// The place list page, as one module that both servers draw (HSA-610): the Next.js route
// (`src/app/(public)/places/page.tsx`) and the plain public server (`src/public-server/`). Each
// server reads the query; everything after that is here.

/** The class of the page's `<article>`. */
export const PLACES_ARTICLE_CLASS = `${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`;

/**
 * The place list's metadata (A4.1, HSA-253). Every view carries a canonical link to the plain
 * `/places`. A search is not indexed (SEO rules: "List and browse pages").
 */
export function placesPageMetadata(query: PlaceListQuery): Promise<Metadata> {
  return pageMetadata({
    title: `Places – ${SITE_NAME}`,
    description: "Every venue in the archive, with its town, its region, the number of shows and the first and last show. Browse by country, region and town.",
    path: PLACES_LIST.path,
    index: isPlainList(PLACES_LIST, query),
  });
}

/** The page's heading and its first line, above the list. */
export function PlacesHeader() {
  return (
    <>
      <h1 className={PAGE_TITLE}>Places</h1>
      <p className="text-body">Every venue in the archive, and the towns, regions and countries around them. A count of shows includes the places inside.</p>
    </>
  );
}

/**
 * The list, read at request time: the build has no database. The browser applies the search and
 * the sort to the whole list (HSA-443), so the server reads it with no search.
 */
export async function PlaceList() {
  const list = await listPublicPlaces(parseQuery(placeListParamsSchema, {}));
  // The venues the list shows, as an ItemList (SEO rules, "List and browse pages").
  return (
    <>
      <RecordListJsonLd kind="Place" rows={list.rows.map((row) => ({ title: row.name, slug: row.slug }))} />
      <p className="text-body">{placeTotalsText(list.totals)}</p>
      <PlaceListView list={list} />
    </>
  );
}
