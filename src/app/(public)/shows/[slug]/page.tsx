import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CiteLine } from "@/components/ui/cite-line";
import { ShowHeader } from "@/components/ui/show/show-header";
import { ShowNeighbours } from "@/components/ui/show/show-neighbours";
import { sameEvent } from "@/lib/data/shows/same-event";
import { PublicText } from "@/components/ui/public-text";
import { CompleteView } from "@/components/ui/show/complete-view";
import { AboutFacts, EventShows } from "@/components/ui/show/complete-sections";
import { VerboseView } from "@/components/ui/show/verbose-view";
import { SourcesView } from "@/components/ui/show/sources-view";
import { getAdjacentPublicShows, getMorePublicShows, getPublicShow } from "@/lib/data/public/show";
import { getPublicSegmentDetails, getPublicSegmentQuotes, getPublicShowGaps, getPublicTalkWords } from "@/lib/data/public/show-details";
import { getPublicShowSources } from "@/lib/data/public/show-sources";
import { buildShowSources, withSourceMarks } from "@/lib/shows/sources";
import { breadcrumbJsonLd, jsonLdText, setlistJsonLd, showJsonLd } from "@/lib/json-ld";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicShow } from "@/lib/data/public/show-types";
import { headingDate, publicDate, showSummary } from "@/lib/data/wording";
import { showTitle } from "@/lib/data/labels";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { buildDetailsRows } from "@/lib/shows/details";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { buildShowStats } from "@/lib/shows/show-stats";
import { DEFAULT_SHOW_VIEW, showCrumbs, showViewHref, showViewOf, type ShowView } from "@/lib/shows/show-views";
import { mayViewSources } from "@/lib/shows/sources-access";
import { sourceTitles } from "@/lib/shows/sources-line";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";

/**
 * Every view of the page carries a canonical link to the plain address, the Complete view: only it
 * is indexed (user, 2026-12-01). The old view names never reach the page: `src/proxy.ts` answers
 * them with a 301 (`renamedView`).
 */
export async function generateMetadata({ params }: PageProps<"/shows/[slug]">): Promise<Metadata> {
  const show = await getPublicShow((await params).slug);
  if (!show) return { title: "Show not found" };
  return pageMetadata({
    title: `${showTitle(show)}, ${publicDate(show.date).text} – shows – ${SITE_NAME}`,
    description: showSummary(show),
    path: showViewHref(show.slug, DEFAULT_SHOW_VIEW),
  });
}

/**
 * The JSON-LD of the page (SEO rules, "Show page"): the `MusicEvent`, each set's `ItemList` and the
 * `BreadcrumbList` of the steps the header draws. The event's source list is the titles the view
 * names: the Complete view's Sources and credits section and the Sources view's list name them; the
 * Verbose view names only their kinds.
 */
function ShowJsonLd({ show, url, origin, view }: { show: PublicShow; url: string; origin: string; view: ShowView }) {
  const steps = showCrumbs(show.date.dateYear).map((step) => ({ name: step.name, url: `${origin}${step.path}` }));
  const blocks = [
    showJsonLd(show, url, view === "verbose" ? [] : sourceTitles(show.citations)),
    ...setlistJsonLd(show.sets, origin),
    breadcrumbJsonLd([...steps, { name: headingDate(show.date), url }]),
  ];
  return blocks.map((block, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(block) }} />);
}

/**
 * `notFound()` here shows the not-found page, but the status is already 200: with Cache
 * Components the page streams after its prerendered shell. The HTTP 404 for an unknown slug comes
 * from `src/proxy.ts`, which runs before the page renders. The data is not cached yet: nothing
 * refreshes a cache after an agent edit (docs/CONVENTIONS.md, section 5), so the page reads fresh.
 *
 * The page opens with the band hero (the header, HSA-567) at full width; the body sits on white in
 * the page column. The Complete view lays its sections out in two columns on a desktop and one on
 * a phone (`CompleteView`, HSA-567). The Verbose view shows every segment in order as a full-width
 * table, with the cards below it (`VerboseView`, HSA-259 and HSA-384). The Sources view puts the
 * claims card first, then the same table with a footnote for every claim with a citation, and the
 * full source list in place of the one-line sources summary (`SourcesView`, HSA-260 and HSA-384).
 */
async function ShowPage({ params, searchParams }: Pick<PageProps<"/shows/[slug]">, "params" | "searchParams">) {
  const show = await getPublicShow((await params).slug);
  if (!show) notFound();
  // A reader who may not see the Sources view gets the default view, with no error page (HSA-419).
  // Only this view reads the session; the other two stay the same for every reader.
  const asked = showViewOf((await searchParams).view);
  const view: ShowView = asked === "sources" && !(await mayViewSources()) ? DEFAULT_SHOW_VIEW : asked;
  const complete = view === "complete";
  const [{ prev, next }, more, event, requestHeaders, details, gaps, evidence, talkWords, quotes] = await Promise.all([
    getAdjacentPublicShows(show.id),
    // Only the Complete view has More shows' date, place and band links (HSA-568).
    complete ? getMorePublicShows(show.id) : null,
    // The other shows of the event, from the show index (no query of its own).
    sameEvent(show.id),
    headers(),
    // Only the Verbose and Sources views read the passages, changes and references.
    complete ? null : getPublicSegmentDetails(show.sets),
    // The gap, debut and counts of each counted song, from the counting module: the Verbose
    // line and the Complete view's Firsts and lasts.
    getPublicShowGaps(show.id),
    // Only the Sources view reads the citations themselves.
    view === "sources" ? getPublicShowSources(show) : null,
    // Only the Complete view has a Stage talk section; it shows the public words of each talk.
    complete ? getPublicTalkWords(show.sets) : undefined,
    // Only the Complete view's footnotes name the works a song quotes (HSA-579).
    complete ? getPublicSegmentQuotes(show.sets) : undefined,
  ]);
  const setlist = buildShowSetlist(show.sets, talkWords, quotes);
  const sources = evidence ? buildShowSources(show, evidence) : null;
  const rows = details ? buildDetailsRows(show.sets, details, gaps) : null;
  const origin = siteOriginFromHeaders(requestHeaders);
  const url = `${origin}${showViewHref(show.slug, DEFAULT_SHOW_VIEW)}`;

  return (
    <article data-show-view={view} className={`${bandThemeClass(show.band)} w-full bg-paper${complete ? " text-show" : ""}`}>
      <ShowJsonLd show={show} url={url} origin={origin} view={view} />
      <ShowHeader show={show} prev={prev} next={next} view={view} />
      <div data-show-body className="mx-auto flex w-full max-w-page flex-col gap-4 px-4 pt-8 sm:px-6 lg:px-10">
        {/* The Complete view puts the facts, the page text and the event's other shows in its own sections. */}
        {!complete && <AboutFacts show={show} />}
        {!complete && show.pageText ? <PublicText source={show.pageText} /> : null}
        {!complete && <EventShows event={event} year={show.date.dateYear} />}
        {sources && rows ? (
          <SourcesView show={show} sets={withSourceMarks(rows, sources.segments)} sources={sources} />
        ) : rows ? (
          <VerboseView show={show} sets={rows} />
        ) : (
          <CompleteView show={show} setlist={setlist} stats={buildShowStats(setlist.sets, gaps)} more={more} />
        )}
        {/* The Complete view's header pills are its only previous and next links (direction C, HSA-570). */}
        {!complete && <ShowNeighbours prev={prev} next={next} where="bottom" />}
      </div>
      <CiteLine url={url} title={`${showTitle(show)}, ${publicDate(show.date).text}`} />
    </article>
  );
}

export default function ShowRoute({ params, searchParams }: PageProps<"/shows/[slug]">) {
  return (
    <Suspense fallback={<p className="mx-auto w-full max-w-page p-8">Loading…</p>}>
      <ShowPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
