import http, { type IncomingMessage, type ServerResponse } from "node:http";
import type { NavItem } from "@/components/ui/site-nav-parts";
import { SECURITY_HEADERS } from "@/lib/security-headers";
import { sendAsset, type AssetTable } from "@/public-server/assets";
import { forwardToNext } from "@/public-server/forward";
import { answerMarkdown } from "@/public-server/markdown-routes";
import type { PageRoute, StoredHtml } from "@/public-server/pages";
import { PlainDocument } from "@/public-server/plain-document";
import { errorPageHtml, renderPage, sendHtml, sendPageHtml } from "@/public-server/render";
import { fetchHeaders, inRequest } from "@/public-server/request-context";
import { HEALTH_PATH } from "@/public-server/static-files";
import { createPartStore, type PartStore } from "@/public-server/stored-parts";
import { hasSessionCookie } from "@/lib/session-cookie";
import { log as writeLog } from "@/lib/reporting/log";
import { reportError } from "@/lib/reporting/server";
import { isBearerHeader } from "@/lib/tokens";
import { ForwardToNext } from "@/public-server/stubs/next-navigation";

export interface PublicServerOptions {
  /** The Next.js server that answers every request this server does not. */
  next: URL;
  assets: AssetTable;
  pages: readonly PageRoute[];
  /** The main menu's items (`mainNavItems`). */
  navItems: () => Promise<readonly NavItem[]>;
  /** The health report and its status (`checkHealth`). */
  health: () => Promise<{ report: unknown; httpStatus: number }>;
  /** Where errors are written: one structured line on standard error, by default. */
  log?: (line: string, error?: unknown) => void;
  /** Where the error of a failed request is reported: Sentry when a key is set, by default. */
  report?: (error: unknown) => void;
  /** Keep the pages' shared parts and use them again (`PUBLIC_SERVER_STORE_PAGES`): off, by default. */
  storePages?: boolean;
  /** The clock of the stored parts (`stored-parts.ts`): `Date.now`, by default. */
  now?: () => number;
}

/** The security headers (`next.config.ts` sends the same list) as one object. */
const OWN_HEADERS: Record<string, string> = Object.fromEntries(SECURITY_HEADERS.map((header) => [header.key, header.value]));

function defaultLog(line: string, error?: unknown): void {
  writeLog("error", `[public-server] ${line}`, {}, error);
}

/** The request's path without its query string: a log line never holds the query. */
function pathOf(raw: string | undefined): string {
  return (raw ?? "").split(/[?#]/, 1)[0];
}

/**
 * The request's address, or null when it is not a plain path. The path is read as a path, never
 * as an address: with a base, `//x/icon.svg` would read as the host `x` and the path `/icon.svg`.
 * A path that starts with `//` (or a full address) matches no page and no file here, so Next.js
 * answers it (HSA-605).
 */
export function requestUrl(raw: string | undefined): URL | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return null;
  try {
    return new URL(`http://localhost${raw}`);
  } catch {
    return null;
  }
}

/** The headers that only Next.js's client router sends. */
const ROUTER_HEADERS = ["rsc", "next-router-state-tree", "next-router-prefetch", "next-router-segment-prefetch"];

/**
 * True when Next.js's client router sent the request: it has one of the router's headers or the
 * `_rsc` query. Next.js answers it with page data, never HTML (HSA-607).
 */
export function isNextRouterRequest(req: IncomingMessage): boolean {
  if (ROUTER_HEADERS.some((name) => req.headers[name] !== undefined)) return true;
  const query = (req.url ?? "").split("#")[0].split("?").slice(1).join("?");
  return new URLSearchParams(query).has("_rsc");
}

/**
 * True when the request may come from someone signed in: it has a session cookie or an agent's
 * Bearer token. The session is not checked; such a request never gets or makes a stored part.
 */
export function isSignedIn(req: IncomingMessage): boolean {
  return hasSessionCookie(req.headers.cookie) || isBearerHeader(req.headers.authorization);
}

/**
 * The page's HTML with the stored HTML in the place of its slot (HSA-632). The slot must be in the
 * page once: anything else is a fault in the route, and the request gets the 500 page.
 */
export function withStoredHtml(page: Buffer, stored: StoredHtml): Buffer {
  const slot = Buffer.from(stored.slot);
  const at = page.indexOf(slot);
  if (at < 0 || page.indexOf(slot, at + slot.length) >= 0) throw new Error(`The page must hold the slot ${stored.slot} once.`);
  return Buffer.concat([page.subarray(0, at), stored.html, page.subarray(at + slot.length)]);
}

/** The path with its escapes decoded, or null when an escape is malformed (Next.js answers that). */
function decodedPath(url: URL): string | null {
  try {
    return decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
}

/**
 * The plain public server (HSA-602): it draws the public pages it knows as complete HTML from the
 * same components and reads as Next.js, and serves the stylesheet, the font, the icons and
 * `public/`. Every other request goes to Next.js unchanged, and its answer comes back unchanged.
 * Every answer of its own has the security headers.
 */
export function createPublicServer(options: PublicServerOptions): http.Server {
  const log = options.log ?? defaultLog;
  const report = options.report ?? reportError;
  const errorHtml = errorPageHtml(options.assets.stylesheet);

  const store = createPartStore(options.now);

  /** Draw the page of a route as finished HTML; null when the route does not serve this address. */
  async function drawPage(route: PageRoute, match: RegExpExecArray, url: URL, headers: Headers, parts: PartStore | null): Promise<Buffer | null> {
    return inRequest(url, headers, async () => {
      try {
        const page = await route.load(match, url, parts);
        if (!page) return null;
        const frame = { stylesheet: options.assets.stylesheet, loadingBar: options.assets.loadingBar, nav: await options.navItems() };
        const html = await renderPage(
          <PlainDocument metadata={page.metadata} frame={frame} pathname={url.pathname}>
            {page.body}
          </PlainDocument>,
        );
        return page.stored ? withStoredHtml(html, page.stored) : html;
      } catch (error) {
        if (error instanceof ForwardToNext) return null;
        throw error;
      }
    }, options.assets.islands);
  }

  /**
   * Answer with the page of a route; false when the route does not serve this address. The page
   * is drawn for each request; the route takes its shared parts from the store when the store is
   * on, except for a signed-in visitor (HSA-614, HSA-632).
   */
  async function answerPage(route: PageRoute, match: RegExpExecArray, url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const parts = options.storePages && !isSignedIn(req) ? store : null;
    const html = await drawPage(route, match, url, fetchHeaders(req.headers), parts);
    if (!html) return false;
    sendPageHtml(res, html, OWN_HEADERS);
    return true;
  }

  /** Answer with what this server has; false sends the request on to Next.js. */
  async function answerOwn(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    if (req.method !== "GET" && req.method !== "HEAD") return false;
    // Next.js's client router asks for page data, not HTML (HSA-607).
    if (isNextRouterRequest(req)) return false;
    const url = requestUrl(req.url);
    const path = url && decodedPath(url);
    if (!url || path === null) return false;
    if (path === HEALTH_PATH) {
      const { report, httpStatus } = await options.health();
      res.writeHead(httpStatus, { ...OWN_HEADERS, "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(report));
      return true;
    }
    if (await sendAsset(options.assets, path, req, res, OWN_HEADERS)) return true;
    // `/llms.txt` and the markdown copies of a show or a song (HSA-654).
    if (await answerMarkdown(path, req, res, OWN_HEADERS)) return true;
    // The routes in order: when one does not serve the address, the next that matches may (HSA-603:
    // `/shows/<slug>` is a show, else a period).
    for (const route of options.pages) {
      const match = route.pattern.exec(path);
      if (match && (await answerPage(route, match, url, req, res))) return true;
    }
    return false;
  }

  return http.createServer((req, res) => {
    answerOwn(req, res)
      .then((answered) => {
        if (answered) return;
        forwardToNext(req, res, options.next, (error) => {
          log(`502 ${req.method} ${pathOf(req.url)}: Next.js at ${options.next.origin} did not answer (${error.message}).`);
          sendHtml(res, 502, errorHtml, OWN_HEADERS);
        });
      })
      .catch((error: unknown) => {
        // Answer first: a fault in the log or the reporter must never keep a visitor waiting.
        if (res.headersSent) res.destroy();
        else sendHtml(res, 500, errorHtml, OWN_HEADERS);
        try {
          log(`500 ${req.method} ${pathOf(req.url)}:`, error);
          report(error);
        } catch {
          // The answer is sent; nothing more to do.
        }
      });
  });
}
