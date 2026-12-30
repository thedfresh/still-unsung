import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { island } from "@/components/ui/island";
import { showListHeading } from "@/components/ui/list/list-facts";
import { ListHero } from "@/components/ui/list/list-hero";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { FilteredCards } from "@/components/ui/show/filtered-cards";
import { lineSections, ShowLineList } from "@/components/ui/show/show-line-list";
import { bandThemeClass } from "@/lib/band-theme";
import type { EveryShowCard } from "@/lib/data/public/show-list-types";
import { breadcrumbJsonLd, jsonLdText } from "@/lib/json-ld";
import { isPlainList } from "@/lib/lists/address";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { isSingle, isWholeYears, periodInSentence, periodPath, periodWords, type Period } from "@/lib/shows/period";
import { browserFilterOf, listHeadingName, listTitle, NO_BROWSER_FILTER, packFlags, type BrowserFilter, type ShowFlags } from "@/lib/shows/show-filters";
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
      // A day of any year in the query names it ("Shows on May 8", HSA-672); the view is not indexed.
      title: listTitle({ dates: null, on: browserFilterOf(query).on }),
      description: SHOWS_DESCRIPTION,
      path: "/shows",
      index: plain,
    });
  }
  return pageMetadata({
    title: listTitle({ dates: period, on: browserFilterOf(query).on }),
    description: `Every show the archive records ${periodInSentence(period)}, in date order, with its setlist.`,
    path: periodPath(period),
    index: plain && isSingle(period) && isWholeYears(period),
  });
}

/** The tinted header, an island: on the plain server it follows the pill row in the browser too. */
const Hero = island("list-hero", ListHero);

/**
 * The page's tinted header (HSA-670), the record pages' own part (`PageHero`): the title and one
 * row of key facts, by the list's one rule (`showListHeading`). With no date the title is "Shows"
 * and the facts end with the years. Under a date ("1978"), the breadcrumb is "Shows" and the facts
 * count only that period's shows. `filter` is the address's filter, as the pill row reads it
 * (`listFilterOf`); the header follows the pills in the browser. No standing line: the
 * description is only in the metadata.
 */
export function ShowsHeader({ flags, span, filter }: { flags: readonly ShowFlags[]; span: { first: number; last: number } | null; filter: BrowserFilter }) {
  return <Hero theme={THEME} heading={showListHeading(flags, span, filter)} />;
}

/**
 * Next.js's `/shows` header (HSA-670): the header and its title are in the page's shell, outside
 * Suspense (SEO rules: "Keep title, summary and the main list out of Suspense"). The parts that
 * read the request stream inside it: the title's words for a date in the query (`title`, with
 * "Shows" as the fallback), the breadcrumb (`top`) and the key facts (`facts`).
 */
export function ShowsShellHeader({ title, top, facts }: { title: ReactNode; top: ReactNode; facts: ReactNode }) {
  return (
    <Hero
      theme={THEME}
      heading={{ name: listHeadingName(NO_BROWSER_FILTER), steps: [], around: null, tiles: [] }}
      title={title}
      top={top}
      facts={facts}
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
 * The plain server's list (HSA-608): the pill row over every listed show as a row with its setlist
 * (HSA-671), in sections by year, each year's heading a link to its year's address. The pills hide
 * rows and empty years in the browser; the server draws the address's filter (its period too) as the
 * same style, so each address shows its shows with no script. `cards` stands in for the cards: the
 * plain server's slot for its stored cards (HSA-632, `src/public-server/stored-list.tsx`).
 */
export function EveryShowCards({ list, cards }: { list: EveryShowCard; cards?: ReactNode }) {
  return (
    <>
      <PillRow base={{ flags: packFlags(list.flags), span: list.span, groups: lineSections(list.cards) }} />
      {cards ?? <ShowLineList cards={list.cards} />}
    </>
  );
}

/**
 * The show list's page body, at `/shows` or at a date address (`period`). `filter` is the
 * address's filter (`listFilterOf`): the header draws it, as the pill row does.
 */
export function ShowsBody({ list, period = null, filter, cards }: { list: EveryShowCard; period?: Period | null; filter: BrowserFilter; cards?: ReactNode }) {
  return (
    <>
      {period && <PeriodCrumbs period={period} />}
      <ShowsHeader flags={list.flags} span={list.span} filter={filter} />
      <ShowsColumn>
        <EveryShowCards list={list} cards={cards} />
      </ShowsColumn>
    </>
  );
}
