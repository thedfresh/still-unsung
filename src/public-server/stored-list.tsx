import type { Metadata } from "next";
import { createElement } from "react";
import { SHOWS_ARTICLE_CLASS, ShowsBody } from "@/components/ui/show/shows-page";
import { ShowTimeline } from "@/components/ui/show/show-timeline";
import { lastAppliedChange } from "@/lib/data/changes/last-change";
import { listEveryShowCard } from "@/lib/data/public/show-list";
import type { EveryShowCard } from "@/lib/data/public/show-list-types";
import type { Period } from "@/lib/shows/period";
import type { BrowserFilter } from "@/lib/shows/show-filters";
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
  list: EveryShowCard;
  /** The cards' HTML: `ShowTimeline` by year, as the page draws it. */
  cards: Buffer;
}

/**
 * Build the list: read every listed show's card and draw the cards. The cards are drawn for no
 * visitor and no address (they read neither), so the same HTML serves every request.
 */
async function buildList(): Promise<BuiltList> {
  const list = await listEveryShowCard();
  const islands = currentRequest()?.islands;
  const cards = await inRequest(new URL("http://localhost/shows"), new Headers(), () => renderPage(<ShowTimeline cards={list.cards} by="year" />), islands);
  return { list, cards };
}

/** The list for one request: from the store when there is one, else read for this request. */
async function showList(store: PartStore | null): Promise<{ list: EveryShowCard; stored?: StoredHtml }> {
  if (!store) return { list: await listEveryShowCard() };
  const built = await store.part(LIST_KEY, lastAppliedChange, buildList, (one) => one.cards.length);
  return { list: built.list, stored: { slot: CARDS_SLOT, html: built.cards } };
}

/**
 * The show list's page on the plain server, at `/shows` (no `period`) or at a date address, with
 * the route's head (`showsPageMetadata`) and the address's filter (`filter`, `listFilterOf`), which
 * the header draws. With a store, the body holds the slot, and the server puts the stored cards
 * there after the render. The HTML is the same with and without the store.
 */
export async function showListPage(store: PartStore | null, head: Promise<Metadata>, period: Period | null, filter: BrowserFilter): Promise<PlainPage> {
  const [metadata, { list, stored }] = await Promise.all([head, showList(store)]);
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
