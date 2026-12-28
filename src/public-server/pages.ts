import type { Metadata } from "next";
import type { ReactNode } from "react";
import type { PartStore } from "@/public-server/stored-parts";
import { PERIOD_ROUTE } from "@/public-server/period-route";
import { SHOW_ROUTE } from "@/public-server/show-route";
import { SHOWS_ROUTE } from "@/public-server/shows-route";
import { PLACE_ROUTE, PLACES_ROUTE } from "@/public-server/place-routes";
import { SONG_ROUTE, SONGS_ROUTE } from "@/public-server/song-routes";
import { PERSON_ROUTE } from "@/public-server/person-routes";
import { BAND_ROUTE, BANDS_ROUTE } from "@/public-server/band-routes";
import { GUIDE_ROUTE, TAPES_WANTED_ROUTE, TEXT_ROUTES, UPDATES_ROUTE } from "@/public-server/text-routes";
import { HOME_ROUTE, SEARCH_ROUTE } from "@/public-server/home-routes";

/** A page the plain server draws: its metadata (as `pageMetadata` gives it) and its body. */
export interface PlainPage {
  metadata: Metadata;
  body: ReactNode;
  /**
   * Finished HTML from the store (`stored-parts.ts`) that goes in the body where its slot is: the
   * server puts it in the page after the render (HSA-632).
   */
  stored?: StoredHtml;
}

/** Stored HTML for a page, and the empty element in the body that it takes the place of. */
export interface StoredHtml {
  /** The empty element as React renders it, such as `<stored-cards></stored-cards>`. */
  slot: string;
  html: Buffer;
}

/**
 * A kind of page the plain server serves: the addresses it answers (`pattern`, on the decoded
 * path), and its read. The read gives null, or calls `notFound()`, for an address it does not
 * serve (an unknown slug, a view it does not draw): the request then goes to the next route that
 * matches, and last to Next.js, so `src/proxy.ts` still gives its 404, 301 and 410.
 * `store` keeps the parts that are the same for every visitor (HSA-632). It is null when the store
 * is off (`PUBLIC_SERVER_STORE_PAGES`) and for a signed-in visitor: the read then builds each part.
 */
export interface PageRoute {
  pattern: RegExp;
  load: (match: RegExpExecArray, url: URL, store: PartStore | null) => Promise<PlainPage | null>;
}

/**
 * The pages of the plain server, tried in order: a route that gives null passes the address to the
 * next one that matches. Every other request goes to Next.js.
 */
export const PAGES: readonly PageRoute[] = [SHOW_ROUTE, PERIOD_ROUTE, SHOWS_ROUTE, SONGS_ROUTE, SONG_ROUTE, PLACES_ROUTE, PLACE_ROUTE, PERSON_ROUTE, BANDS_ROUTE, BAND_ROUTE, ...TEXT_ROUTES, TAPES_WANTED_ROUTE, UPDATES_ROUTE, GUIDE_ROUTE, HOME_ROUTE, SEARCH_ROUTE];
