import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PERIOD_ROUTE } from "@/public-server/period-route";
import { SHOW_ROUTE } from "@/public-server/show-route";
import { SHOWS_ROUTE } from "@/public-server/shows-route";
import { PLACE_ROUTE, PLACES_ROUTE } from "@/public-server/place-routes";
import { SONG_ROUTE, SONGS_ROUTE } from "@/public-server/song-routes";
import { PEOPLE_ROUTE, PERSON_ROUTE } from "@/public-server/person-routes";
import { BAND_ROUTE, BANDS_ROUTE } from "@/public-server/band-routes";
import { GUIDE_ROUTE, TAPES_WANTED_ROUTE, TEXT_ROUTES } from "@/public-server/text-routes";
import { HOME_ROUTE, SEARCH_ROUTE } from "@/public-server/home-routes";

/** A page the plain server draws: its metadata (as `pageMetadata` gives it) and its body. */
export interface PlainPage {
  metadata: Metadata;
  body: ReactNode;
}

/**
 * A kind of page the plain server serves: the addresses it answers (`pattern`, on the decoded
 * path), and its read. The read gives null, or calls `notFound()`, for an address it does not
 * serve (an unknown slug, a view it does not draw): the request then goes to the next route that
 * matches, and last to Next.js, so `src/proxy.ts` still gives its 404, 301 and 410.
 */
export interface PageRoute {
  pattern: RegExp;
  load: (match: RegExpExecArray, url: URL) => Promise<PlainPage | null>;
  /** Set only on a page the server may store and send again (HSA-614, `stored-pages.ts`). */
  stored?: StoredRoute;
}

/** How the server stores a route's page. */
export interface StoredRoute {
  /**
   * The one address the page is stored under and drawn for, or null when this address is not
   * stored. Two addresses that draw the same HTML give the same address.
   */
  address: (url: URL) => URL | null;
  /** When the data the page shows last changed (`lastAppliedChange`). */
  changedAt: () => Promise<Date | null>;
}

/**
 * The pages of the plain server, tried in order: a route that gives null passes the address to the
 * next one that matches. Every other request goes to Next.js.
 */
export const PAGES: readonly PageRoute[] = [SHOW_ROUTE, PERIOD_ROUTE, SHOWS_ROUTE, SONGS_ROUTE, SONG_ROUTE, PLACES_ROUTE, PLACE_ROUTE, PEOPLE_ROUTE, PERSON_ROUTE, BANDS_ROUTE, BAND_ROUTE, ...TEXT_ROUTES, TAPES_WANTED_ROUTE, GUIDE_ROUTE, HOME_ROUTE, SEARCH_ROUTE];
