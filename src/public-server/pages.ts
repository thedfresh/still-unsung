import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SHOW_ROUTE } from "@/public-server/show-route";

/** A page the plain server draws: its metadata (as `pageMetadata` gives it) and its body. */
export interface PlainPage {
  metadata: Metadata;
  body: ReactNode;
}

/**
 * A kind of page the plain server serves: the addresses it answers (`pattern`, on the decoded
 * path), and its read. The read gives null, or calls `notFound()`, for an address it does not
 * serve (an unknown slug, a view it does not draw): the request then goes to Next.js, so
 * `src/proxy.ts` still gives its 404, 301 and 410.
 */
export interface PageRoute {
  pattern: RegExp;
  load: (match: RegExpExecArray, url: URL) => Promise<PlainPage | null>;
}

/** The pages of the plain server; every other request goes to Next.js. */
export const PAGES: readonly PageRoute[] = [SHOW_ROUTE];
