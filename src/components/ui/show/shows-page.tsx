import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { island } from "@/components/ui/island";
import { showListTiles } from "@/components/ui/list/list-facts";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { PageHero } from "@/components/ui/record/page-hero";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { FilteredCards } from "@/components/ui/show/filtered-cards";
import { ShowTimeline, timelineGroups } from "@/components/ui/show/show-timeline";
import { bandThemeClass } from "@/lib/band-theme";
import type { EveryShowCard } from "@/lib/data/public/show-list-types";
import { breadcrumbJsonLd, jsonLdText } from "@/lib/json-ld";
import { isPlainList } from "@/lib/lists/address";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { isSingle, isWholeYears, periodInSentence, periodPath, periodWords, type Period } from "@/lib/shows/period";
import { listFacts, listTitle, NO_BROWSER_FILTER, packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { siteOriginFromHeaders } from "@/lib/site-url";
import type { ShowListQuery } from "@/lib/validation/show-list";

// The shows page's parts that both servers draw (HSA-608, HSA-631): its metadata, its header and
// its list. Next.js lists `/shows` as slim rows (`src/app/(public)/shows/page.tsx`); the plain
// public server draws every listed show's full card (`src/public-server/shows-route.tsx`). Each
// date address (`/shows/1978`, `/shows/1978-05`, `/shows/1977-1979`) is the same list with its
// period as the date filter, on both servers (`src/public-server/period-route.tsx`,
// `src/app/(public)/years/[period]/page.tsx`).

const THEME = bandThemeClass({ slug: "robert-hunter" });

/** The class of the page's outer `<article>`: the Hunter band's theme, the whole width. The tinted header spans it; the body is in the page column (`ShowsColumn`). */
export const SHOWS_ARTICLE_CLASS = `${THEME} w-full`;

/**
 * The page's description for search engines (HSA-670): the line the page used to show under its
 * title, and how to find a show. The page itself has no standing text.
 */
export const SHOWS_DESCRIPTION = "Every show Robert Hunter is known to have played. Find any show by years, band, kind of show, recording or setlist. Each show's page has its setlist, notes and recordings.";

/**
 * The page's metadata. With no period: the plain `/shows` is indexed, its canonical link is
 * `/shows`, and a filtered view is not indexed (SEO rules, "List and browse pages"). A date address
 * (HSA-631) names its period ("Shows in 1978", "Shows from 1977 to 1979") and is its own canonical
 * address. Only a plain year is indexed and in the sitemap; a month, a day, a range and an address
 * with other filters are `noindex, follow`.
 */
export function showsPageMetadata(query: ShowListQuery, period: Period | null = null): Promise<Metadata> {
  const plain = isPlainList(SHOWS_LIST, query) && query.page === 1;
  if (!period) {
    return pageMetadata({
      title: listTitle(null),
      description: SHOWS_DESCRIPTION,
      path: "/shows",
      index: plain,
    });
  }
  return pageMetadata({
    title: listTitle(period),
    description: `Every show the archive records ${periodInSentence(period)}, in date order, with its setlist.`,
    path: periodPath(period),
    index: plain && isSingle(period) && isWholeYears(period),
  });
}

/**
 * The page's tinted header (HSA-670), the record pages' own part (`PageHero`): the title and one
 * row of key facts. At `/shows` the title is "Shows" and the facts end with the years. A date
 * address names its period ("1978") under the breadcrumb "Shows", and counts only its shows. The
 * facts count the listed shows with the list's own rule (`listFacts`). No standing line: the
 * description is only in the metadata.
 */
export function ShowsHeader({ flags, span, period = null, dates = period }: { flags: readonly ShowFlags[]; span: { first: number; last: number } | null; period?: Period | null; dates?: Period | null }) {
  const facts = listFacts(flags, { ...NO_BROWSER_FILTER, dates });
  const name = period ? periodWords(period) : "Shows";
  return (
    <PageHero
      theme={THEME}
      name={name}
      top={period ? <Breadcrumbs steps={[{ name: "Shows", path: "/shows" }]} current={name} tinted /> : undefined}
      facts={<FactTiles tiles={showListTiles(facts, dates ? null : span)} />}
    />
  );
}

/** The page's body under its header: the page column. */
export function ShowsColumn({ children }: { children: ReactNode }) {
  return <div className={`${PAGE_COLUMN} flex flex-col gap-4 py-6`}>{children}</div>;
}

/** A date address's breadcrumb JSON-LD (HSA-603): Shows, then the period. */
export async function PeriodCrumbs({ period }: { period: Period }) {
  const origin = siteOriginFromHeaders(await headers());
  const crumbs = breadcrumbJsonLd([
    { name: "Shows", url: `${origin}/shows` },
    { name: periodWords(period), url: `${origin}${periodPath(period)}` },
  ]);
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />;
}

/** The pill row, the page's one island: the cards stay server HTML after it (HSA-606). */
const PillRow = island("filtered-cards", FilteredCards);

/**
 * The plain server's list (HSA-608): the pill row over every listed show as the year page's full
 * card, in sections by year, each year's heading a link to its year's address. The pills hide cards
 * and empty years in the browser; the server draws the address's filter (its period too) as the
 * same style, so each address shows its shows with no script. `cards` stands in for the cards: the
 * plain server's slot for its stored cards (HSA-632, `src/public-server/stored-list.tsx`).
 */
export function EveryShowCards({ list, cards }: { list: EveryShowCard; cards?: ReactNode }) {
  const groups = timelineGroups(list.cards, "year").map((group) => ({ key: group.key, ids: group.cards.map((card) => card.id) }));
  return (
    <>
      <PillRow base={{ flags: packFlags(list.flags), span: list.span, groups }} />
      {cards ?? <ShowTimeline cards={list.cards} by="year" />}
    </>
  );
}

/** The show list's page body, at `/shows` or at a date address (`period`). */
export function ShowsBody({ list, period = null, cards }: { list: EveryShowCard; period?: Period | null; cards?: ReactNode }) {
  return (
    <>
      {period && <PeriodCrumbs period={period} />}
      <ShowsHeader flags={list.flags} span={list.span} period={period} />
      <ShowsColumn>
        <EveryShowCards list={list} cards={cards} />
      </ShowsColumn>
    </>
  );
}
