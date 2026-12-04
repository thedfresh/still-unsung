import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublicText } from "@/components/ui/public-text";
import { CiteBlock, SourcesLine, WrittenAbout } from "@/components/ui/show/show-foot";
import { ShowHeader } from "@/components/ui/show/show-header";
import { AlsoAt } from "@/components/ui/show/also-at";
import { sameEvent } from "@/lib/data/shows/same-event";
import { DetailsView } from "@/components/ui/show/details-view";
import { SetlistView, ViewSwitch } from "@/components/ui/show/setlist-view";
import { RecordNotes } from "@/components/ui/record-notes";
import { Footnotes, Lineup, Recordings, StageTalk } from "@/components/ui/show/show-sections";
import { getAdjacentPublicShows, getPublicShow } from "@/lib/data/public/show";
import { getPublicSegmentDetails, getPublicShowGaps, getPublicTalkWords } from "@/lib/data/public/show-details";
import { getPublicShowSources } from "@/lib/data/public/show-sources";
import { Claims, Evidence, SourceList } from "@/components/ui/show/sources-view";
import { buildShowSources, withSourceMarks } from "@/lib/shows/sources";
import { jsonLdText, showJsonLd } from "@/lib/json-ld";
import { bandThemeClass } from "@/lib/band-theme";
import { publicDate, showSummary } from "@/lib/data/wording";
import { showTitle } from "@/lib/data/labels";
import { buildDetailsRows } from "@/lib/shows/details";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { showViewHref, showViewOf } from "@/lib/shows/show-views";
import { sourcesLine } from "@/lib/shows/sources-line";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";

/**
 * Every view of the page carries a canonical link to the plain address, the Show view: only it is
 * indexed (user, 2026-12-01). `?view=complete` never reaches the page: `src/proxy.ts` redirects it.
 */
export async function generateMetadata({ params }: PageProps<"/shows/[slug]">): Promise<Metadata> {
  const show = await getPublicShow((await params).slug);
  if (!show) return { title: "Show not found" };
  const canonical = `${siteOriginFromHeaders(await headers())}${showViewHref(show.slug, "show")}`;
  return {
    title: `${showTitle(show)}, ${publicDate(show.date).text} – shows – ${SITE_NAME}`,
    description: showSummary(show),
    alternates: { canonical },
  };
}

/**
 * `notFound()` here shows the not-found page, but the status is already 200: with Cache
 * Components the page streams after its prerendered shell. The HTTP 404 for an unknown slug comes
 * from `src/proxy.ts`, which runs before the page renders. The data is not cached yet: nothing
 * refreshes a cache after an agent edit (docs/CONVENTIONS.md, section 5), so the page reads fresh.
 *
 * The Details view shows every segment in order, with what the Show view leaves out (HSA-259).
 * The Sources view is the Details view plus a footnote for every claim with a citation, and the
 * full source list in place of the one-line sources summary (HSA-260).
 */
async function ShowPage({ params, searchParams }: Pick<PageProps<"/shows/[slug]">, "params" | "searchParams">) {
  const show = await getPublicShow((await params).slug);
  if (!show) notFound();
  const view = showViewOf((await searchParams).view);
  const [{ prev, next }, event, requestHeaders, details, gaps, evidence, talkWords] = await Promise.all([
    getAdjacentPublicShows(show.id),
    // The other shows of the event, from the show index (no query of its own).
    sameEvent(show.id),
    headers(),
    // Only the Details and Sources views read the passages, changes and references.
    view === "show" ? null : getPublicSegmentDetails(show.sets),
    // The gap of each counted song, from the counting module: the Details and Sources views only.
    view === "show" ? undefined : getPublicShowGaps(show.id),
    // Only the Sources view reads the citations themselves.
    view === "sources" ? getPublicShowSources(show) : null,
    // Only the Show view has a Stage talk section; it shows the public words of each talk.
    view === "show" ? getPublicTalkWords(show.sets) : undefined,
  ]);
  const setlist = buildShowSetlist(show.sets, talkWords);
  const sources = evidence ? buildShowSources(show, evidence) : null;
  const rows = details ? buildDetailsRows(show.sets, details, gaps) : null;
  const url = `${siteOriginFromHeaders(requestHeaders)}${showViewHref(show.slug, "show")}`;

  return (
    <article className={`${bandThemeClass(show.band)} mx-auto w-full max-w-site px-0 py-4 sm:px-6 sm:py-6`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(showJsonLd(show)) }} />
      <div className="overflow-hidden border-y border-l-8 border-band-border bg-paper shadow-card sm:rounded-card sm:border-r">
        <ShowHeader show={show} prev={prev} next={next} />
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
          {show.pageText ? <PublicText source={show.pageText} /> : null}
          <AlsoAt event={event} year={show.date.dateYear} />
          <p className="text-body">{showSummary(show)}</p>
          <ViewSwitch slug={show.slug} view={view} />
          {sources && (
            <>
              <Evidence labels={sources.evidence} />
              <Claims claims={sources.claims} />
            </>
          )}
          {rows ? (
            <section aria-labelledby="setlist" className="flex flex-col gap-3">
              <h2 id="setlist" className="text-lead font-semibold text-band-ink">
                Every segment in order
              </h2>
              <DetailsView sets={sources ? withSourceMarks(rows, sources.segments) : rows} />
            </section>
          ) : (
            <>
              <section aria-labelledby="setlist" className="flex flex-col gap-3">
                <h2 id="setlist" className="text-lead font-semibold text-band-ink">
                  Setlist
                </h2>
                <SetlistView setlist={setlist} />
              </section>
              <Footnotes footnotes={setlist.footnotes} />
            </>
          )}
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 px-4 sm:px-0 md:grid-cols-2">
        <div className="flex flex-col gap-6">
          {/* In Details the talk sits in its place in the order, so it is not repeated here. */}
          {!rows && <StageTalk entries={setlist.talk} />}
          <RecordNotes notes={show.notes} id="show-notes" title="Show notes" />
        </div>
        <div className="flex flex-col gap-6">
          <Lineup lineup={show.lineup} fromBand={show.lineupFromBand} notes={sources?.lineup} />
          <Recordings recordings={show.recordings} sources={sources?.recordings} />
          <WrittenAbout writtenAbout={show.writtenAbout} mentionedIn={show.mentionedIn} />
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-4 px-4 sm:px-0">
        {/* The Sources view gives the full list in place of the one-line summary. */}
        {sources ? (
          <SourceList view={sources} />
        ) : (
          <SourcesLine labels={sourcesLine(show.citations)} href={showViewHref(show.slug, "sources")} />
        )}
        <CiteBlock facts={{ url, title: `${showTitle(show)}, ${publicDate(show.date).text}`, updatedAt: show.updatedAt, accessed: new Date() }} />
      </div>
    </article>
  );
}

export default function ShowRoute({ params, searchParams }: PageProps<"/shows/[slug]">) {
  return (
    <Suspense fallback={<p className="mx-auto w-full max-w-site p-8">Loading…</p>}>
      <ShowPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
