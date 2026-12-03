import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecordNotes } from "@/components/ui/band/band-sections";
import { PersonBands, PersonCredits, PersonFacts, PersonSang, PersonShows } from "@/components/ui/person/person-sections";
import { CiteBlock, WrittenAbout } from "@/components/ui/show/show-foot";
import { LINK, OutsideLinks } from "@/components/ui/song/song-sections";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { breadcrumbJsonLd, jsonLdText, personJsonLd } from "@/lib/json-ld";
import { publicHref } from "@/lib/record-links";
import { SITE_NAME } from "@/lib/site-config";
import { personSummary, publicDate } from "@/lib/data/wording";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { showsPageParamsSchema } from "@/lib/validation/people-list";
import { parseQuery } from "@/lib/validation/song-list";

/** Every page of the shows list carries a canonical link to the plain address. */
export async function generateMetadata({ params, searchParams }: PageProps<"/people/[slug]">): Promise<Metadata> {
  // The same arguments as the page, so the two share one read.
  const { page } = parseQuery(showsPageParamsSchema, await searchParams);
  const person = await getPublicPersonPage((await params).slug, page);
  if (!person) return { title: "Person not found" };
  const canonical = `${siteOriginFromHeaders(await headers())}${publicHref("Person", person.slug)}`;
  return { title: `${person.name} – people – ${SITE_NAME}`, alternates: { canonical } };
}

/**
 * The person page (A5.4, HSA-254). `src/proxy.ts` gives an unknown or private slug a real 404
 * before the page renders. A person has no band theme of their own, so the page uses Robert
 * Hunter's. The page text (item 144) has no field yet. The email is never read.
 */
async function PersonPage({ params, searchParams }: Pick<PageProps<"/people/[slug]">, "params" | "searchParams">) {
  const { page } = parseQuery(showsPageParamsSchema, await searchParams);
  const [{ slug }, requestHeaders] = await Promise.all([params, headers()]);
  const person = await getPublicPersonPage(slug, page);
  if (!person) notFound();
  const origin = siteOriginFromHeaders(requestHeaders);
  const path = publicHref("Person", person.slug) ?? "/people";
  const url = `${origin}${path}`;
  const crumbs = breadcrumbJsonLd([
    { name: "People", url: `${origin}/people` },
    { name: person.name, url },
  ]);
  const summary = personSummary({
    name: person.name,
    instruments: person.instruments,
    asMember: person.asMember,
    asGuest: person.asGuest,
    totalShows: person.totalShows,
    first: person.first ? publicDate(person.first.date).text : null,
    last: person.last ? publicDate(person.last.date).text : null,
  });

  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto w-full max-w-site px-0 py-4 sm:px-6 sm:py-6`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(personJsonLd(person, url)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
      <nav aria-label="Breadcrumb" className="mb-3 px-4 text-small sm:px-0">
        <ol className="flex flex-wrap gap-1">
          <li>
            <Link href="/people" className={LINK}>
              People
            </Link>
            <span aria-hidden="true"> ›</span>
          </li>
          <li aria-current="page">{person.name}</li>
        </ol>
      </nav>
      <div className="overflow-hidden border-y border-l-8 border-band-border bg-paper shadow-card sm:rounded-card sm:border-r">
        <header className="flex flex-col gap-1 border-b border-band-border bg-band-bg px-4 py-4 sm:px-5">
          <p className="font-semibold text-band-ink">Person</p>
          <h1 className="break-words text-section font-semibold text-ink">{person.name}</h1>
        </header>
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
          <p className="text-body">{summary}</p>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <PersonFacts person={person} />
            <PersonBands person={person} />
          </div>
          <PersonSang person={person} />
          <PersonCredits person={person} />
          <RecordNotes notes={person.notes} id="person-notes" />
          <PersonShows person={person} pageHref={(n) => (n > 1 ? `${path}?page=${n}#shows-section` : `${path}#shows-section`)} />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 px-4 sm:px-0 md:grid-cols-2">
        <WrittenAbout writtenAbout={person.writtenAbout} mentionedIn={person.mentionedIn} />
        <OutsideLinks links={person.links} about="the person" />
      </div>
      <div className="mt-6 flex flex-col gap-4 px-4 sm:px-0">
        <CiteBlock facts={{ url, title: person.name, updatedAt: person.updatedAt, accessed: new Date() }} />
      </div>
    </article>
  );
}

export default function PersonRoute({ params, searchParams }: PageProps<"/people/[slug]">) {
  return (
    <Suspense fallback={<p className="mx-auto w-full max-w-site p-8">Loading…</p>}>
      <PersonPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
