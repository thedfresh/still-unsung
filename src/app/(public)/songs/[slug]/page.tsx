import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MarkdownBody } from "@/components/ui/markdown-body";
import { CiteBlock, WrittenAbout } from "@/components/ui/show/show-foot";
import { Performances } from "@/components/ui/song/performances";
import { Credits, HEADING, LINK, OutsideLinks, Releases, SongFacts, SuiteParts, Versions } from "@/components/ui/song/song-sections";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import type { PublicNote } from "@/lib/data/public/show-types";
import { bandThemeClass } from "@/lib/band-theme";
import { breadcrumbJsonLd, jsonLdText, workJsonLd } from "@/lib/json-ld";
import { publicHref } from "@/lib/record-links";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { parseQuery, songPageParamsSchema } from "@/lib/validation/song-list";
import { songSummary } from "@/lib/works/song-words";

/** Every page of the performances list carries a canonical link to the plain address. */
export async function generateMetadata({ params }: PageProps<"/songs/[slug]">): Promise<Metadata> {
  const work = await getPublicWorkPage((await params).slug);
  if (!work) return { title: "Song not found" };
  const canonical = `${siteOriginFromHeaders(await headers())}${publicHref("Work", work.slug)}`;
  return { title: `${work.title} – songs – ${SITE_NAME}`, alternates: { canonical } };
}

/** A page of the performances list, keeping the fragments choice in the address. */
function performancesHref(path: string, page: number, fragments: boolean): string {
  const query = new URLSearchParams();
  if (fragments) query.set("fragments", "1");
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return `${path}${text ? `?${text}` : ""}#performances-section`;
}

function SongNotes({ notes }: { notes: PublicNote[] }) {
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby="song-notes">
      <h2 id="song-notes" className={HEADING}>
        Notes
      </h2>
      <div className="flex flex-col gap-3">
        {notes.map((note) => (
          <MarkdownBody key={note.id} source={note.body} />
        ))}
      </div>
    </section>
  );
}

/**
 * The song page (A3.2 to A3.4, HSA-252). `src/proxy.ts` gives an unknown or private slug a real
 * 404 before the page renders. The data is not cached yet (CONVENTIONS section 5). No lyrics and no
 * version wording: the text policy holds until it is decided otherwise (HSA-199, item 88).
 */
async function SongPage({ params, searchParams }: Pick<PageProps<"/songs/[slug]">, "params" | "searchParams">) {
  const work = await getPublicWorkPage((await params).slug);
  if (!work) notFound();
  const { page, fragments } = parseQuery(songPageParamsSchema, await searchParams);
  const [plays, requestHeaders] = await Promise.all([getPublicWorkPerformances(work.id, page, undefined, fragments), headers()]);
  const origin = siteOriginFromHeaders(requestHeaders);
  const path = publicHref("Work", work.slug) ?? "/songs";
  const url = `${origin}${path}`;
  const crumbs = breadcrumbJsonLd([
    { name: "Songs", url: `${origin}/songs` },
    { name: work.title, url },
  ]);

  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto w-full max-w-site px-0 py-4 sm:px-6 sm:py-6`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(workJsonLd(work, url)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
      <nav aria-label="Breadcrumb" className="mb-3 px-4 text-small sm:px-0">
        <ol className="flex flex-wrap gap-1">
          <li>
            <Link href="/songs" className={LINK}>
              Songs
            </Link>
            <span aria-hidden="true"> ›</span>
          </li>
          <li aria-current="page">{work.title}</li>
        </ol>
      </nav>
      <div className="overflow-hidden border-y border-l-8 border-band-border bg-paper shadow-card sm:rounded-card sm:border-r">
        <header className="flex flex-col gap-1 border-b border-band-border bg-band-bg px-4 py-4 sm:px-5">
          <p className="font-semibold capitalize text-band-ink">{work.kind}</p>
          <h1 className="break-words text-section font-semibold text-ink">{work.title}</h1>
          {work.alsoKnownAs.length > 0 && <p className="text-small text-body">Also known as: {work.alsoKnownAs.join("; ")}</p>}
        </header>
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
          <p className="text-body">{songSummary(work, plays)}</p>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Credits work={work} />
            <SongFacts work={work} />
          </div>
          <Performances plays={plays} pageHref={(n) => performancesHref(path, n, fragments)} action={`${path}#performances-section`} />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 px-4 sm:px-0 md:grid-cols-2">
        <div className="flex flex-col gap-6">
          <SuiteParts suite={work.suite} partOf={work.partOf} />
          <Versions versions={work.versions} />
          <SongNotes notes={work.notes} />
        </div>
        <div className="flex flex-col gap-6">
          <Releases sources={work.sources} />
          <WrittenAbout writtenAbout={work.writtenAbout} mentionedIn={work.mentionedIn} />
          <OutsideLinks links={work.links} />
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-4 px-4 sm:px-0">
        <CiteBlock facts={{ url, title: work.title, updatedAt: work.updatedAt, accessed: new Date() }} />
      </div>
    </article>
  );
}

export default function SongRoute({ params, searchParams }: PageProps<"/songs/[slug]">) {
  return (
    <Suspense fallback={<p className="mx-auto w-full max-w-site p-8">Loading…</p>}>
      <SongPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
