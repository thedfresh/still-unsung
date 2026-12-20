import http, { type IncomingMessage, type ServerResponse } from "node:http";
import type { NavItem } from "@/components/ui/site-nav-parts";
import { SECURITY_HEADERS } from "@/lib/security-headers";
import { sendAsset, type AssetTable } from "@/public-server/assets";
import { forwardToNext } from "@/public-server/forward";
import type { PageRoute } from "@/public-server/pages";
import { PlainDocument } from "@/public-server/plain-document";
import { errorPageHtml, sendHtml, sendPage } from "@/public-server/render";
import { fetchHeaders, inRequest } from "@/public-server/request-context";
import { HEALTH_PATH } from "@/public-server/static-files";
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
  /** Where errors are written: standard error, by default. */
  log?: (line: string, error?: unknown) => void;
}

/** The security headers (`next.config.ts` sends the same list) as one object. */
const OWN_HEADERS: Record<string, string> = Object.fromEntries(SECURITY_HEADERS.map((header) => [header.key, header.value]));

function defaultLog(line: string, error?: unknown): void {
  console.error(`[public-server] ${line}`, ...(error === undefined ? [] : [error]));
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
  const errorHtml = errorPageHtml(options.assets.stylesheet);

  /** Draw the page of a route; false when the route does not serve this address. */
  async function answerPage(route: PageRoute, match: RegExpExecArray, url: URL, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    return inRequest(url, fetchHeaders(req.headers), async () => {
      try {
        const page = await route.load(match, url);
        if (!page) return false;
        const frame = { stylesheet: options.assets.stylesheet, nav: await options.navItems() };
        await sendPage(
          res,
          <PlainDocument metadata={page.metadata} frame={frame} pathname={url.pathname}>
            {page.body}
          </PlainDocument>,
          OWN_HEADERS,
        );
        return true;
      } catch (error) {
        if (error instanceof ForwardToNext) return false;
        throw error;
      }
    }, options.assets.islands);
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
          log(`502 ${req.method} ${req.url}: Next.js at ${options.next.origin} did not answer (${error.message}).`);
          sendHtml(res, 502, errorHtml, OWN_HEADERS);
        });
      })
      .catch((error: unknown) => {
        log(`500 ${req.method} ${req.url}:`, error);
        if (res.headersSent) res.destroy();
        else sendHtml(res, 500, errorHtml, OWN_HEADERS);
      });
  });
}
