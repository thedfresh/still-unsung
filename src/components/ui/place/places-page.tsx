import type { Metadata } from "next";
import { RecordListJsonLd } from "@/components/ui/json-ld-blocks";
import { placeListTiles } from "@/components/ui/list/list-facts";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { PageHero } from "@/components/ui/record/page-hero";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { PlaceListView } from "@/components/ui/place/place-list-view";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicPlaces } from "@/lib/data/public/place-list";
import { isPlainList } from "@/lib/lists/address";
import { parseQuery } from "@/lib/lists/query";
import { PLACES_LIST } from "@/lib/places/place-list";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import { placeListParamsSchema, type PlaceListQuery } from "@/lib/validation/place-list";

// The place list page, as one module that both servers draw (HSA-610): the Next.js route
// (`src/app/(public)/places/page.tsx`) and the plain public server (`src/public-server/`). Each
// server reads the query; everything after that is here.

const THEME = bandThemeClass({ slug: "robert-hunter" });

/** The class of the page's `<article>`: the whole width. The tinted header spans it; the list is in the page column. */
export const PLACES_ARTICLE_CLASS = `${THEME} w-full`;

/** The page's description for search engines. The page's old intro line is part of it (HSA-670): the page has no standing text. */
export const PLACES_DESCRIPTION =
  "Every venue in the archive, and the towns, regions and countries around them, with the number of shows and the first and last show. A count of shows includes the places inside. Browse by country, region and town.";

/**
 * The place list's metadata (A4.1, HSA-253). Every view carries a canonical link to the plain
 * `/places`. A search is not indexed (SEO rules: "List and browse pages").
 */
export function placesPageMetadata(query: PlaceListQuery): Promise<Metadata> {
  return pageMetadata({
    title: `Places – ${SITE_NAME}`,
    description: PLACES_DESCRIPTION,
    path: PLACES_LIST.path,
    index: isPlainList(PLACES_LIST, query),
  });
}

/**
 * The page under the article, read at request time: the build has no database. First the tinted
 * header (HSA-670), the record pages' own part (`PageHero`), with the venues, towns and countries
 * that have a counted show as its key facts; then the list. No standing line: the description is
 * only in the metadata. The browser applies the search and the sort to the whole list (HSA-443),
 * so the server reads it with no search.
 */
export async function PlaceList() {
  const list = await listPublicPlaces(parseQuery(placeListParamsSchema, {}));
  // The venues the list shows, as an ItemList (SEO rules, "List and browse pages").
  return (
    <>
      <RecordListJsonLd kind="Place" rows={list.rows.map((row) => ({ title: row.name, slug: row.slug }))} />
      <PageHero theme={THEME} name="Places" facts={<FactTiles tiles={placeListTiles(list.totals)} />} />
      <div className={`${PAGE_COLUMN} flex flex-col gap-4 py-6`}>
        <PlaceListView list={list} />
      </div>
    </>
  );
}
