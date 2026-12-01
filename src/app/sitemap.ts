import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { listPublicBandAddresses } from "@/lib/data/public/band";
import { listPublicPersonAddresses } from "@/lib/data/public/person";
import { listPublicPlaceAddresses } from "@/lib/data/public/place";
import { listPublicShowAddresses } from "@/lib/data/public/show";
import { listPublicShowYears } from "@/lib/data/public/show-list";
import { listPublicWorkAddresses } from "@/lib/data/public/work";
import { publicHref } from "@/lib/record-links";
import { periodPath, yearPeriod } from "@/lib/shows/period";
import { showViewHref } from "@/lib/shows/show-views";
import { siteOriginFromHeaders } from "@/lib/site-url";

/**
 * The sitemap: the home page, the song list, the page of every public song (HSA-252), the place list
 * and the page of every public place at each level of the tree (HSA-253), the show list and the
 * page of every year with a counted show (HSA-251), and the plain
 * address of every public show, never a `?view=`
 * address (user, 2026-12-01). It reads at request time: the build has no database
 * (docs/CONVENTIONS.md, section 5).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const origin = siteOriginFromHeaders(await headers());
  const [shows, works, places, bands, people, years] = await Promise.all([
    listPublicShowAddresses(),
    listPublicWorkAddresses(),
    listPublicPlaceAddresses(),
    listPublicBandAddresses(),
    listPublicPersonAddresses(),
    listPublicShowYears(),
  ]);
  return [
    { url: `${origin}/` },
    { url: `${origin}/shows` },
    ...years.map((year) => ({ url: `${origin}${periodPath(yearPeriod(year))}` })),
    { url: `${origin}/songs` },
    { url: `${origin}/places` },
    { url: `${origin}/bands` },
    { url: `${origin}/people` },
    { url: `${origin}/about` },
    { url: `${origin}/credits` },
    { url: `${origin}/contact` },
    ...bands.map((band) => ({ url: `${origin}${publicHref("Band", band.slug)}`, lastModified: band.updatedAt })),
    ...people.map((person) => ({ url: `${origin}${publicHref("Person", person.slug)}`, lastModified: person.updatedAt })),
    ...places.map((place) => ({ url: `${origin}${publicHref("Place", place.slug)}`, lastModified: place.updatedAt })),
    ...works.map((work) => ({ url: `${origin}${publicHref("Work", work.slug)}`, lastModified: work.updatedAt })),
    ...shows.map((show) => ({ url: `${origin}${showViewHref(show.slug, "show")}`, lastModified: show.updatedAt })),
  ];
}
