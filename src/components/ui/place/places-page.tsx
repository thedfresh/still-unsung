import type { Metadata } from "next";
import type { ReactNode } from "react";
import type { PublicPlaceList } from "@/lib/data/public/place-types";
import { RecordListJsonLd } from "@/components/ui/json-ld-blocks";
import { placeListTiles } from "@/components/ui/list/list-facts";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { PageHero } from "@/components/ui/record/page-hero";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { PlaceListView } from "@/components/ui/place/place-list-view";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicPlaces } from "@/lib/data/public/place-list";
import { isPlainList } from "@/lib/lists/address";
import { PLACES_LIST } from "@/lib/places/place-list";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import type { PlaceListQuery } from "@/lib/validation/place-list";

// The place list page, as one module that both servers draw (HSA-610): the Next.js route
// (`src/app/(public)/places/page.tsx`) and the plain public server (`src/public-server/`). Each
// server reads the query; everything after that is here.

const THEME = bandThemeClass({ slug: "robert-hunter" });

/** The class of the page's `<article>`: the whole width. The tinted header spans it; the list is in the page column. */
export const PLACES_ARTICLE_CLASS = `${THEME} w-full`;

/** The page's description for search engines. The page's old intro line is part of it (HSA-670): the page has no standing text. */
export const PLACES_DESCRIPTION =
  "Every venue in the archive, and the towns, regions and countries around them, with the number of shows and the first and last show. A count of shows includes the places inside. Pick a country, a state, a town, or a band or player.";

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
 * The tinted header (HSA-670), the record pages' own part (`PageHero`), with the venues, towns and
 * countries that have a counted show as its key facts (`PlaceFacts`). On Next.js the header is in
 * the shell and only the facts stream. No standing line: the description is only in the metadata.
 */
export function PlacesHeader({ facts }: { facts: ReactNode }) {
  return <PageHero theme={THEME} name="Places" facts={facts} />;
}

/** What the page reads at request time: the query and the list. */
export interface PlacePageData {
  query: PlaceListQuery;
  list: PublicPlaceList;
}

/**
 * Read the list at request time: the build has no database. The server applies the four pills
 * (HSA-673); the browser applies the search and the sort to the whole list (HSA-443), so the
 * server reads it with no search.
 */
export async function readPlaceList(query: PlaceListQuery): Promise<PlacePageData> {
  return { query, list: await listPublicPlaces({ ...query, q: "" }) };
}

/** The header's key facts: the venues listed, and their towns and countries, so a pick narrows them too. */
export function PlaceFacts({ data }: { data: PlacePageData }) {
  return <FactTiles tiles={placeListTiles(data.list.totals)} />;
}

/** The list under the header. The plain list carries the venues as an ItemList (SEO rules, "List and browse pages"); a search or a pick is not indexed. */
export function PlaceListBody({ data }: { data: PlacePageData }) {
  const { list } = data;
  return (
    <>
      {isPlainList(PLACES_LIST, data.query) && <RecordListJsonLd kind="Place" rows={list.rows.map((row) => ({ title: row.name, slug: row.slug }))} />}
      <div className={`${PAGE_COLUMN} flex flex-col gap-4 py-6`}>
        <PlaceListView list={list} />
      </div>
    </>
  );
}

/** The page under the article on the plain public server, which draws it whole: the header, then the list. */
export async function PlaceList({ query }: { query: PlaceListQuery }) {
  const data = await readPlaceList(query);
  return (
    <>
      <PlacesHeader facts={<PlaceFacts data={data} />} />
      <PlaceListBody data={data} />
    </>
  );
}
