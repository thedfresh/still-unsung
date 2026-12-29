import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { listPathsWithContent, pagesWithContent } from "@/lib/data/menu";
import { listPublicBandAddresses } from "@/lib/data/public/band";
import { listPublicPersonAddresses } from "@/lib/data/public/person";
import { listPublicPlaceAddresses } from "@/lib/data/public/place";
import { listPublicShowAddresses } from "@/lib/data/public/show";
import { listPublicShowYears } from "@/lib/data/public/show-list";
import { listPublicWorkAddresses } from "@/lib/data/public/work";
import { publicHref } from "@/lib/record-links";
import { periodPath, yearPeriod } from "@/lib/shows/period";
import { DEFAULT_SHOW_VIEW, showViewHref } from "@/lib/shows/show-views";
import { TAPES_PATH, tapesViewHref } from "@/lib/shows/tapes-wanted";
import { EXPLORE_PATH } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { UPDATES_PATH } from "@/lib/updates/updates-view";

/**
 * The sitemap: the home page, each list page, the page of every public song (HSA-252), place
 * (HSA-253) and show, the page of every year with a counted show (HSA-251), every public guide
 * page that has a body, the tapes page and its setlist view (HSA-666) and Recent updates (HSA-655). A show gets its plain address, never a `?view=` address (user,
 * 2026-12-01). A list page and a guide page are listed only when they have real content: the
 * same check as the main menu (`pagesWithContent`, HSA-43). It reads at request time: the build
 * has no database (docs/CONVENTIONS.md, section 5).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const origin = siteOriginFromHeaders(await headers());
  const [shows, works, places, bands, people, years, present] = await Promise.all([
    listPublicShowAddresses(),
    listPublicWorkAddresses(),
    listPublicPlaceAddresses(),
    listPublicBandAddresses(),
    listPublicPersonAddresses(),
    listPublicShowYears(),
    pagesWithContent(),
  ]);
  const lists = listPathsWithContent(present).map((path) => ({ url: `${origin}${path}` }));
  return [
    { url: `${origin}/` },
    ...lists,
    ...years.map((year) => ({ url: `${origin}${periodPath(yearPeriod(year))}` })),
    // The home page's text is a guide page too (`home`); the home page is listed once, above.
    ...present.guides.filter((guide) => guide.path !== "/").map((guide) => ({ url: `${origin}${guide.path}`, lastModified: guide.updatedAt })),
    { url: `${origin}/contact` },
    // Explore (HSA-667) always has its cards.
    { url: `${origin}${EXPLORE_PATH}` },
    // The tapes page always has its views; its guide page, when it has a body, is listed above at the same address.
    // Its setlist view is indexed too (HSA-666); "No setlist or recording" is not.
    ...(present.guides.some((guide) => guide.path === TAPES_PATH) ? [] : [{ url: `${origin}${TAPES_PATH}` }]),
    { url: `${origin}${tapesViewHref("setlist")}` },
    // Recent updates (HSA-655): only the view it opens on; a filtered view is not indexed.
    { url: `${origin}${UPDATES_PATH}` },
    ...bands.map((band) => ({ url: `${origin}${publicHref("Band", band.slug)}`, lastModified: band.updatedAt })),
    ...people.map((person) => ({ url: `${origin}${publicHref("Person", person.slug)}`, lastModified: person.updatedAt })),
    ...places.map((place) => ({ url: `${origin}${publicHref("Place", place.slug)}`, lastModified: place.updatedAt })),
    ...works.map((work) => ({ url: `${origin}${publicHref("Work", work.slug)}`, lastModified: work.updatedAt })),
    ...shows.map((show) => ({ url: `${origin}${showViewHref(show.slug, DEFAULT_SHOW_VIEW)}`, lastModified: show.updatedAt })),
  ];
}
