import { createElement } from "react";
import { SHOWS_ARTICLE_CLASS, ShowsBody, showsPageMetadata } from "@/components/ui/show/shows-page";
import { ShowLineList } from "@/components/ui/show/show-line-list";
import { lastAppliedChange } from "@/lib/data/changes/last-change";
import { listEveryShowCard, listShowCards } from "@/lib/data/public/show-list";
import type { ShowCardList } from "@/lib/data/public/show-list-types";
import type { Period } from "@/lib/shows/period";
import { hasLinkFilters } from "@/lib/shows/link-filters";
import type { BrowserFilter } from "@/lib/shows/show-filters";
import type { ShowListQuery } from "@/lib/validation/show-list";
import type { PlainPage, StoredHtml } from "@/public-server/pages";
import { renderPage } from "@/public-server/render";
import { currentRequest, inRequest } from "@/public-server/request-context";
import type { PartStore } from "@/public-server/stored-parts";

/**
 * The show list's one built card list (HSA-632), shared by `/shows` and every date address
 * (`/shows/1978`, `/shows/1977-1979`): each sends every listed show's card and hides some. The
 * store keeps the list's data (for the filter row) and the cards' finished HTML, until the archive
 * changes (`lastAppliedChange`). Each request draws the rest of its page: the head, the filter row
 * and its starting state, which hide the cards.
 */

/** The key of the list in the store. */
const LIST_KEY = "show-list";

/** The empty element in the page that the stored cards' HTML takes the place of. */
const CARDS_SLOT_TAG = "stored-cards";
export const CARDS_SLOT = `<${CARDS_SLOT_TAG}></${CARDS_SLOT_TAG}>`;

interface BuiltList {
  list: ShowCardList;
  /** The rows' HTML: `ShowLineList`, as the page draws it. */
  cards: Buffer;
}

/**
 * Build the list: read every listed show's card and draw the cards. The cards are drawn for no
 * visitor and no address (they read neither), so the same HTML serves every request.
 */
async function buildList(): Promise<BuiltList> {
  const list = await listEveryShowCard();
  const islands = currentRequest()?.islands;
  const cards = await inRequest(new URL("http://localhost/shows"), new Headers(), () => renderPage(<ShowLineList cards={list.cards} />), islands);
  return { list, cards };
}

/**
 * The list for one request: from the store when there is one, else read for this request. A list
 * the server filters (a song, a place, a band or player; HSA-674) is never stored: it loads its own
 * shows only.
 */
async function showList(store: PartStore | null, query: ShowListQuery): Promise<{ list: ShowCardList; stored?: StoredHtml }> {
  if (hasLinkFilters(query)) return { list: await listShowCards(query) };
  if (!store) return { list: await listEveryShowCard() };
  const built = await store.part(LIST_KEY, lastAppliedChange, buildList, (one) => one.cards.length);
  return { list: built.list, stored: { slot: CARDS_SLOT, html: built.cards } };
}

/**
 * The show list's page on the plain server, at `/shows` (no `period`) or at a date address, with
 * its head (`showsPageMetadata`) and the address's filter (`filter`, `listFilterOf`), which
 * the header draws. With a store, the body holds the slot, and the server puts the stored cards
 * there after the render. The HTML is the same with and without the store.
 */
export async function showListPage(store: PartStore | null, query: ShowListQuery, period: Period | null, filter: BrowserFilter): Promise<PlainPage> {
  const { list, stored } = await showList(store, query);
  // A date in the query is the same view as its date address (HSA-631): the head names it.
  const metadata = await showsPageMetadata(query, period ?? filter.dates, list.links);
  return {
    metadata,
    body: (
      <article className={SHOWS_ARTICLE_CLASS}>
        <ShowsBody list={list} period={period} filter={filter} cards={stored && createElement(CARDS_SLOT_TAG)} />
      </article>
    ),
    stored,
  };
}
