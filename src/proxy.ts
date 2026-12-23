import { NextResponse, type NextRequest } from "next/server";
import { createClosedAdapter } from "@/lib/data/auth-adapter";
import { changesetExists } from "@/lib/data/changes/pending";
import { resolve } from "@/lib/data/addresses";
import { entityExists } from "@/lib/data/entity-lists";
import { guidePageExists } from "@/lib/data/guide-pages";
import { showExists } from "@/lib/data/shows/review";
import { findCurrentUser } from "@/lib/data/users";
import { parseId } from "@/lib/ids";
import { entityKindOf } from "@/lib/entity-lists";
import { listConfigBySlug } from "@/lib/lists/config";
import { isSingle, parsePeriod, periodPath, periodText } from "@/lib/shows/period";
import { periodRedirect } from "@/lib/shows/show-list";
import { renamedView, viewAddress, viewParam } from "@/lib/shows/show-views";
import { parseShowListQuery } from "@/lib/validation/show-list";
import { SESSION_COOKIES } from "@/lib/session-cookie";

/** The user ID of a valid, unexpired database session in the request, or null. */
async function sessionUserId(request: NextRequest): Promise<string | null> {
  for (const name of SESSION_COOKIES) {
    const token = request.cookies.get(name)?.value;
    if (!token) continue;
    const found = await createClosedAdapter().getSessionAndUser?.(token);
    if (found && found.session.expires > new Date()) return found.user.id;
  }
  return null;
}

/** The path of the request with its escapes decoded, or "" when an escape is malformed. */
function decodedPath(request: NextRequest): string {
  try {
    return decodeURIComponent(request.nextUrl.pathname);
  } catch {
    // A malformed escape is not a path: it falls through to the 404.
    return "";
  }
}

/** The page that a 410 shows: the error layout, in the site frame. */
const GONE_PAGE = "/gone";

/**
 * The 410 for a deleted record, with the removed page as its body. A rewrite cannot carry the
 * status to a page (Next.js sends 200), so the proxy reads the page from this server over plain
 * http, with only the request's cookie (never its forwarding or upgrade headers), within two
 * seconds, and sends it with 410. If that read fails, a short page stands in.
 */
async function goneResponse(request: NextRequest): Promise<NextResponse> {
  const headers = { "content-type": "text/html; charset=utf-8" };
  try {
    const url = new URL(GONE_PAGE, request.url);
    url.protocol = "http:";
    const cookie = request.headers.get("cookie");
    const page = await fetch(url, { headers: cookie ? { cookie } : {}, cache: "no-store", signal: AbortSignal.timeout(2000) });
    if (page.ok) return new NextResponse(await page.text(), { status: 410, headers });
  } catch {
    // Fall through to the short page.
  }
  return new NextResponse("<!doctype html><title>Gone</title><p>This page was removed.</p>", { status: 410, headers });
}

/** The public paths that the addresses module answers (HSA-298): record pages, old addresses, placeholders. */
const ADDRESS_PATH = /^\/(?:(?:shows|songs|places|bands|people|guides|event|song|venue|band|musician)\/[^/]+|event|song|venue|band|musician|people|hunter|blog|published-works|beta|design)$/;

/**
 * Answer a public path through `resolve` before any HTML is sent: the page itself, one 301 from an
 * old address or an old index, a 410 for a deleted record (the removed page), a 302 for an empty
 * placeholder, a period at `/shows/<date>` (a day, a month, a year or a range: the show list with
 * that date filter, HSA-631), or a real 404.
 */
async function addressResponse(request: NextRequest): Promise<NextResponse | null> {
  if (!ADDRESS_PATH.test(request.nextUrl.pathname)) return null;
  const answer = await resolve(decodedPath(request));
  const search = request.nextUrl.search;
  switch (answer.type) {
    case "redirect": {
      // A renamed view on an old address: one hop, with the new view name.
      const target = new URL(answer.to + search, request.url);
      const renamed = target.pathname.startsWith("/shows/") ? renamedView(target.searchParams.get("view")) : null;
      if (renamed) {
        const param = viewParam(renamed);
        if (param) target.searchParams.set("view", param);
        else target.searchParams.delete("view");
      }
      return NextResponse.redirect(target, answer.status);
    }
    case "gone":
      return goneResponse(request);
    case "range":
      // The page lives at an internal route; the address stays `/shows/<period>`.
      return NextResponse.rewrite(new URL(`/years/${periodText(answer.period)}${search}`, request.url));
    case "not-found":
      return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
    case "record": {
      // An old view name (`?view=details`, `compact`, `complete`) answers one permanent redirect to its new address.
      const renamed = answer.kind === "Show" ? renamedView(request.nextUrl.searchParams.get("view")) : null;
      if (renamed) {
        // Keep every other query parameter (utm_source and so on); change only the view.
        const target = new URL(viewAddress(answer.path, renamed), request.url);
        for (const [key, value] of request.nextUrl.searchParams) if (key !== "view") target.searchParams.append(key, value);
        return NextResponse.redirect(target, 301);
      }
      return NextResponse.next();
    }
  }
}

/**
 * The old period addresses. The year, month and day pages live at
 * `/shows/<period>` (see `addressResponse`). The old `/1978`, `/1978-05`, `/1978-05-13` and
 * `/years/1978` answer with one permanent redirect to the new address. A path that starts with
 * four digits but is not a real single period (a range, a bad date) is a 404. A typed date on the
 * show list with no other filter goes to its page (A2.3). Null for any other path.
 */
function periodResponse(request: NextRequest): NextResponse | null {
  const path = request.nextUrl.pathname;
  if (path === "/shows") {
    const params: Record<string, string[]> = {};
    for (const key of new Set(request.nextUrl.searchParams.keys())) params[key] = request.nextUrl.searchParams.getAll(key);
    const target = periodRedirect(parseShowListQuery(params));
    return target ? NextResponse.redirect(new URL(target, request.url), 307) : NextResponse.next();
  }
  const short = /^\/(\d{4}[-0-9]*)$/.exec(path);
  const long = /^\/years\/([^/]+)$/.exec(path);
  if (!short && !long) return null;
  const period = parsePeriod((short ?? long)?.[1] ?? "");
  if (!period || !isSingle(period)) return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  return NextResponse.redirect(new URL(`${periodPath(period)}${request.nextUrl.search}`, request.url), 301);
}

/**
 * A real HTTP 404 for a bad or unknown ID on the admin editor of a record (`/admin/<kind>/<id>`). With Cache Components a
 * page streams after its prerendered shell, so `notFound()` inside the page can only show the
 * not-found page with status 200. The proxy runs before the page renders, so it can set the status.
 *
 * Only a signed-in admin gets the 404. Anyone else passes through to the page, which sends them
 * to the sign-in page, so a signed-out request learns nothing about which shows exist. The proxy
 * only decides the status: the page still checks the sign-in itself.
 */
// Build every rewrite and redirect URL from `request.url`, never from `request.nextUrl`: Next.js
// renames a 127.x host to `localhost` in `nextUrl`, and behind nginx a rewrite to that address
// looks external and fails with a 500 (HSA-331, `skipProxyUrlNormalize` in next.config.ts).
export async function proxy(request: NextRequest) {
  const period = periodResponse(request);
  if (period) return period;
  const address = await addressResponse(request);
  if (address) return address;
  const userId = await sessionUserId(request);
  const user = userId ? await findCurrentUser(userId) : null;
  if (user?.role !== "ADMIN") return NextResponse.next();
  const parts = request.nextUrl.pathname.split("/");
  if (parts[2] === "guide-pages") {
    const pageId = parseId(parts[3]);
    if (pageId !== null && (await guidePageExists(pageId))) return NextResponse.next();
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }
  if (parts[2] === "lists") {
    if (listConfigBySlug(parts[3] ?? "")) return NextResponse.next();
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }
  const catalogue = entityKindOf(parts[2] ?? "");
  if (catalogue) {
    const recordId = parseId(parts[3]);
    if (recordId !== null && (await entityExists(catalogue, recordId))) return NextResponse.next();
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }
  const pending = parts[2] === "changes";
  const id = parseId(parts[pending ? 4 : 3]);
  if (id !== null && (await (pending ? changesetExists(id) : showExists(id)))) return NextResponse.next();
  // A path with no route renders the app's not-found page, with status 404.
  return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
}

export const config = { matcher: [
    "/admin/shows/:id",
    "/admin/:kind(works|people|bands|places|sources)/:id",
    "/admin/:kind(works)/:id/lyrics",
    "/admin/changes/pending/:id",
    "/admin/lists/:list",
    "/admin/guide-pages/:id",
    "/shows/:slug",
    "/songs/:slug",
    "/places/:slug",
    "/bands/:slug",
    "/people/:slug",
    "/people",
    "/event/:slug",
    "/song/:slug",
    "/venue/:slug",
    "/band/:slug",
    "/musician/:slug",
    "/guides/:slug",
    "/event",
    "/song",
    "/venue",
    "/band",
    "/musician",
    "/hunter",
    "/blog",
    "/published-works",
    "/beta",
    "/design",
    "/shows",
    "/years/:period",
    "/:period(\\d\\d\\d\\d[-0-9]*)",
  ] };
