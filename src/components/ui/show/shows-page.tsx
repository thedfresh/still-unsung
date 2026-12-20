import type { Metadata } from "next";
import { island } from "@/components/ui/island";
import { FilteredCards } from "@/components/ui/show/filtered-cards";
import { ShowTimeline, timelineGroups } from "@/components/ui/show/show-timeline";
import type { EveryShowCard } from "@/lib/data/public/show-list-types";
import { isPlainList } from "@/lib/lists/address";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { packFlags } from "@/lib/shows/show-filters";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { SITE_NAME } from "@/lib/site-config";
import type { ShowListQuery } from "@/lib/validation/show-list";

// The shows page's parts that both servers draw (HSA-608): its metadata and its header. Next.js
// lists the shows as slim rows (`src/app/(public)/shows/page.tsx`); the plain public server draws
// every listed show's full card under the same header (`src/public-server/shows-route.tsx`).

/**
 * The page's metadata. Only the plain page is indexed; its canonical link is `/shows`. A filtered
 * view is not indexed (SEO rules, "List and browse pages").
 */
export function showsPageMetadata(query: ShowListQuery): Promise<Metadata> {
  return pageMetadata({
    title: `Shows – ${SITE_NAME}`,
    description: "Find any show in the archive by years, band, kind of show, recording or setlist. Each show's page has its setlist, notes and recordings.",
    path: "/shows",
    index: isPlainList(SHOWS_LIST, query) && query.page === 1,
  });
}

/** The page's heading and its one line. */
export function ShowsHeader() {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-section font-semibold text-ink">Shows</h1>
      <p className="text-body">Every show Robert Hunter is known to have played. Each show&apos;s page has its setlist, notes and recordings.</p>
    </header>
  );
}

/** The pill row, the page's one island: the cards stay server HTML after it (HSA-606). */
const PillRow = island("filtered-cards", FilteredCards);

/**
 * The plain server's list (HSA-608): the pill row over every listed show as the year page's full
 * card, in sections by year, each year's heading a link to its year page. The pills hide cards
 * and empty years in the browser; the server draws the address's filter as the same style.
 */
export function EveryShowCards({ list }: { list: EveryShowCard }) {
  const groups = timelineGroups(list.cards, "year").map((group) => ({ key: group.key, ids: group.cards.map((card) => card.id) }));
  return (
    <>
      <PillRow base={{ flags: packFlags(list.flags), span: list.span, groups }} />
      <ShowTimeline cards={list.cards} by="year" />
    </>
  );
}
