import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BandFacts, BandMembers, BandShows, BandWorks, RecordNotes } from "@/components/ui/band/band-sections";
import { CiteBlock, WrittenAbout } from "@/components/ui/show/show-foot";
import { LINK, OutsideLinks } from "@/components/ui/song/song-sections";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicBandPage } from "@/lib/data/public/band";
import { bandJsonLd, breadcrumbJsonLd, jsonLdText } from "@/lib/json-ld";
import { publicHref } from "@/lib/record-links";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { bandSummary, publicDate } from "@/lib/data/wording";
import { showsPageParamsSchema } from "@/lib/validation/people-list";
import { parseQuery } from "@/lib/validation/song-list";

/** Every page of the shows list carries a canonical link to the plain address. */
export async function generateMetadata({ params, searchParams }: PageProps<"/bands/[slug]">): Promise<Metadata> {
  // The same arguments as the page, so the two share one read.
  const { page } = parseQuery(showsPageParamsSchema, await searchParams);
  const band = await getPublicBandPage((await params).slug, page);
  if (!band) return { title: "Band not found" };
  const canonical = `${siteOriginFromHeaders(await headers())}${publicHref("Band", band.slug)}`;
  return { title: `${band.name} – bands – ${SITE_NAME}`, alternates: { canonical } };
}

/**
 * The band page (A5.2, HSA-254). `src/proxy.ts` gives an unknown or private slug a real 404 before
 * the page renders. The page sits on the band's theme. The page text (item 144) has no field yet.
 */
async function BandPage({ params, searchParams }: Pick<PageProps<"/bands/[slug]">, "params" | "searchParams">) {
  const { page } = parseQuery(showsPageParamsSchema, await searchParams);
  const [{ slug }, requestHeaders] = await Promise.all([params, headers()]);
  const band = await getPublicBandPage(slug, page);
  if (!band) notFound();
  const origin = siteOriginFromHeaders(requestHeaders);
  const path = publicHref("Band", band.slug) ?? "/bands";
  const url = `${origin}${path}`;
  const crumbs = breadcrumbJsonLd([
    { name: "Bands", url: `${origin}/bands` },
    { name: band.name, url },
  ]);
  const summary = bandSummary({
    name: band.name,
    isHunterBand: band.isHunterBand,
    members: new Set(band.members.map((member) => member.person.id)).size,
    totalShows: band.totalShows,
    first: band.first ? publicDate(band.first.date).text : null,
    last: band.last ? publicDate(band.last.date).text : null,
  });

  return (
    <article className={`${bandThemeClass(band)} mx-auto w-full max-w-site px-0 py-4 sm:px-6 sm:py-6`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(bandJsonLd(band, url)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
      <nav aria-label="Breadcrumb" className="mb-3 px-4 text-small sm:px-0">
        <ol className="flex flex-wrap gap-1">
          <li>
            <Link href="/bands" className={LINK}>
              Bands
            </Link>
            <span aria-hidden="true"> ›</span>
          </li>
          <li aria-current="page">{band.name}</li>
        </ol>
      </nav>
      <div className="overflow-hidden border-y border-l-8 border-band-border bg-paper shadow-card sm:rounded-card sm:border-r">
        <header className="flex flex-col gap-1 border-b border-band-border bg-band-bg px-4 py-4 sm:px-5">
          <p className="font-semibold text-band-ink">{band.isHunterBand ? "Band" : "Band he sat in with"}</p>
          <h1 className="break-words text-section font-semibold text-ink">{band.name}</h1>
        </header>
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
          <p className="text-body">{summary}</p>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <BandFacts band={band} />
            <BandMembers members={band.members} />
          </div>
          <BandWorks band={band} />
          <RecordNotes notes={band.notes} id="band-notes" />
          <BandShows band={band} pageHref={(n) => (n > 1 ? `${path}?page=${n}#shows-section` : `${path}#shows-section`)} />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 px-4 sm:px-0 md:grid-cols-2">
        <WrittenAbout writtenAbout={band.writtenAbout} mentionedIn={band.mentionedIn} />
        <OutsideLinks links={band.links} about="the band" />
      </div>
      <div className="mt-6 flex flex-col gap-4 px-4 sm:px-0">
        <CiteBlock facts={{ url, title: band.name, updatedAt: band.updatedAt, accessed: new Date() }} />
      </div>
    </article>
  );
}

export default function BandRoute({ params, searchParams }: PageProps<"/bands/[slug]">) {
  return (
    <Suspense fallback={<p className="mx-auto w-full max-w-site p-8">Loading…</p>}>
      <BandPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
