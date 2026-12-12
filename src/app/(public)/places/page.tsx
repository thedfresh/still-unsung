import type { Metadata } from "next";
import { Suspense } from "react";
import { PlaceBrowse, PlaceListView } from "@/components/ui/place/place-list-view";
import { listPublicPlaceRoots, listPublicPlaces } from "@/lib/data/public/place-list";
import { bandThemeClass } from "@/lib/band-theme";
import { isPlainList } from "@/lib/lists/address";
import { parseQuery } from "@/lib/lists/query";
import { PLACES_LIST } from "@/lib/places/place-list";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import { placeListParamsSchema } from "@/lib/validation/place-list";

/**
 * The place list (A4.1, HSA-253). Every view carries a canonical link to the plain `/places`. A
 * search is not indexed (SEO rules: "List and browse pages").
 */
export async function generateMetadata({ searchParams }: PageProps<"/places">): Promise<Metadata> {
  const query = parseQuery(placeListParamsSchema, await searchParams);
  return pageMetadata({
    title: `Places – ${SITE_NAME}`,
    description: "Every venue in the archive, with its town, its region and the number of shows. Browse by country, region and town.",
    path: "/places",
    index: isPlainList(PLACES_LIST, query),
  });
}

/**
 * The list reads at request time: the build has no database. The browser applies the search and
 * the sort to the whole list (HSA-443), so the server reads it with no search.
 */
async function PlaceList({ searchParams }: Pick<PageProps<"/places">, "searchParams">) {
  await searchParams; // Read at request time, like every list page; the browser reads the search and the sort.
  const [list, roots] = await Promise.all([listPublicPlaces(parseQuery(placeListParamsSchema, {})), listPublicPlaceRoots()]);
  return (
    <>
      <PlaceBrowse roots={roots} />
      <h2 className="text-lead font-semibold text-band-ink">All venues</h2>
      <PlaceListView list={list} />
    </>
  );
}

export default function PlacesRoute({ searchParams }: PageProps<"/places">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">Places</h1>
      <p className="text-body">
        Every venue in the archive, and the towns, regions and countries around them. A count of shows includes the places inside.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <PlaceList searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
