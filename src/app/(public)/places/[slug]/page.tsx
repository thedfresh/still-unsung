import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PlaceChildren, PlaceFacts, PlaceNames, PlaceNotes, PlaceShows } from "@/components/ui/place/place-sections";
import { CiteBlock, WrittenAbout } from "@/components/ui/show/show-foot";
import { LINK, OutsideLinks } from "@/components/ui/song/song-sections";
import { getPublicPlacePage } from "@/lib/data/public/place";
import { bandThemeClass } from "@/lib/band-theme";
import { breadcrumbJsonLd, jsonLdText, placeJsonLd } from "@/lib/json-ld";
import { kindText, placeSummary, publicDate } from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { placePageParamsSchema } from "@/lib/validation/place-list";
import { parseQuery } from "@/lib/validation/song-list";

/** Every page of the shows list carries a canonical link to the plain address. */
export async function generateMetadata({ params, searchParams }: PageProps<"/places/[slug]">): Promise<Metadata> {
  // The same arguments as the page, so the two share one read.
  const { page } = parseQuery(placePageParamsSchema, await searchParams);
  const place = await getPublicPlacePage((await params).slug, page);
  if (!place) return { title: "Place not found" };
  const canonical = `${siteOriginFromHeaders(await headers())}${publicHref("Place", place.slug)}`;
  return { title: `${place.name} – places – ${SITE_NAME}`, alternates: { canonical } };
}

/**
 * The place page (A4.2, HSA-253), and one level of the place tree: a country, a region, a town or a
 * venue. `src/proxy.ts` gives an unknown or private slug a real 404 before the page renders. The
 * data is not cached yet (CONVENTIONS section 5). The page text (item 144) has no field yet.
 */
async function PlacePage({ params, searchParams }: Pick<PageProps<"/places/[slug]">, "params" | "searchParams">) {
  const { page } = parseQuery(placePageParamsSchema, await searchParams);
  const [{ slug }, requestHeaders] = await Promise.all([params, headers()]);
  const place = await getPublicPlacePage(slug, page);
  if (!place) notFound();
  const origin = siteOriginFromHeaders(requestHeaders);
  const path = publicHref("Place", place.slug) ?? "/places";
  const url = `${origin}${path}`;
  const crumbs = breadcrumbJsonLd([
    { name: "Places", url: `${origin}/places` },
    ...place.chain.map((one) => ({ name: one.name, url: `${origin}${publicHref("Place", one.slug) ?? "/places"}` })),
    { name: place.name, url },
  ]);
  const parent = place.chain.at(-1);
  const summary = placeSummary({
    name: place.name,
    kind: place.kind,
    isVenue: place.isVenue,
    parent: parent?.name ?? null,
    totalShows: place.totalShows,
    first: place.first ? publicDate(place.first.date).text : null,
    last: place.last ? publicDate(place.last.date).text : null,
  });

  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto w-full max-w-site px-0 py-4 sm:px-6 sm:py-6`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(placeJsonLd(place, url)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
      <nav aria-label="Breadcrumb" className="mb-3 px-4 text-small sm:px-0">
        <ol className="flex flex-wrap gap-1">
          <li>
            <Link href="/places" className={LINK}>
              Places
            </Link>
            <span aria-hidden="true"> ›</span>
          </li>
          {place.chain.map((one) => (
            <li key={one.id}>
              {one.slug ? (
                <Link href={publicHref("Place", one.slug) ?? "/places"} className={LINK}>
                  {one.name}
                </Link>
              ) : (
                one.name
              )}
              <span aria-hidden="true"> ›</span>
            </li>
          ))}
          <li aria-current="page">{place.name}</li>
        </ol>
      </nav>
      <div className="overflow-hidden border-y border-l-8 border-band-border bg-paper shadow-card sm:rounded-card sm:border-r">
        <header className="flex flex-col gap-1 border-b border-band-border bg-band-bg px-4 py-4 sm:px-5">
          <p className="font-semibold text-band-ink">{kindText(place.kind)}</p>
          <h1 className="break-words text-section font-semibold text-ink">{place.name}</h1>
        </header>
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
          <p className="text-body">{summary}</p>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <PlaceFacts place={place} />
            <PlaceChildren name={place.name} places={place.children} />
          </div>
          <PlaceNames names={place.names} />
          <PlaceNotes notes={place.notes} />
          <PlaceShows place={place} pageHref={(n) => (n > 1 ? `${path}?page=${n}#shows-section` : `${path}#shows-section`)} />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 px-4 sm:px-0 md:grid-cols-2">
        <WrittenAbout writtenAbout={place.writtenAbout} mentionedIn={place.mentionedIn} />
        <OutsideLinks links={place.links} about="the place" />
      </div>
      <div className="mt-6 flex flex-col gap-4 px-4 sm:px-0">
        <CiteBlock facts={{ url, title: place.name, updatedAt: place.updatedAt, accessed: new Date() }} />
      </div>
    </article>
  );
}

export default function PlaceRoute({ params, searchParams }: PageProps<"/places/[slug]">) {
  return (
    <Suspense fallback={<p className="mx-auto w-full max-w-site p-8">Loading…</p>}>
      <PlacePage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
