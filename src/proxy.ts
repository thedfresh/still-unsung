import { NextResponse, type NextRequest } from "next/server";
import { createClosedAdapter } from "@/lib/data/auth-adapter";
import { changesetExists } from "@/lib/data/changes/pending";
import { resolve } from "@/lib/data/addresses";
import { entityExists } from "@/lib/data/entity-lists";
import { showExists } from "@/lib/data/shows/review";
import { findCurrentUser } from "@/lib/data/users";
import { parseId } from "@/lib/ids";
import { entityKindOf } from "@/lib/entity-lists";
import { listConfigBySlug } from "@/lib/lists/config";
import { parsePeriod, periodText } from "@/lib/shows/period";
import { periodRedirect } from "@/lib/shows/show-list";
import { isRetiredView } from "@/lib/shows/show-views";
import { parseShowListQuery } from "@/lib/validation/show-list";

/** The Auth.js session cookie: the secure name is used over HTTPS. */
const SESSION_COOKIES = ["__Secure-authjs.session-token", "authjs.session-token"];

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

/** The public paths that the addresses module answers (HSA-298): record pages, old addresses, placeholders. */
const ADDRESS_PATH = /^\/(?:(?:shows|songs|places|bands|people|event|song|venue|band|musician)\/[^/]+|hunter|blog|published-works|guides\/(?:deep-dives|researchers))$/;

/**
 * Answer a public path through `resolve` before any HTML is sent: the page itself, one 301 from an
 * old address, a 410 for a deleted record, a 302 for an empty placeholder, a date range at
 * `/shows/<date>` (shown by the year page until the range pages arrive), or a real 404.
 */
async function addressResponse(request: NextRequest): Promise<NextResponse | null> {
  if (!ADDRESS_PATH.test(request.nextUrl.pathname)) return null;
  const answer = await resolve(decodedPath(request));
  const search = request.nextUrl.search;
  switch (answer.type) {
    case "redirect":
      return NextResponse.redirect(new URL(`${answer.to}${search}`, request.url), answer.status);
    case "gone":
      // The not-found page always sends 404, so the proxy sends the 410 itself, with a short page.
      return new NextResponse("<!doctype html><title>Gone</title><p>This page was removed.</p>", {
        status: 410,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    case "range":
      return NextResponse.rewrite(new URL(`/years/${periodText(answer.period)}${search}`, request.url));
    case "not-found":
      return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
    case "record": {
      // The retired view answers with a permanent redirect to the plain address, the Show view.
      if (answer.kind === "Show" && isRetiredView(request.nextUrl.searchParams.get("view"))) {
        return NextResponse.redirect(new URL(answer.path, request.url), 301);
      }
      return NextResponse.next();
    }
  }
}

/**
 * The period addresses (D1, HSA-251). `/1978`, `/1978-05`, `/1978-05-13` and `/1978--1980` show the
 * page at `/years/<period>`; that address itself answers with a permanent redirect to the short
 * one. A path that starts with four digits but is not a real period is a 404. A typed date on the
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
  if (!period) return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  const text = periodText(period);
  const search = request.nextUrl.search;
  // One address per period: "/1978--1978" and "/years/1978" both answer with "/1978".
  if (long || short?.[1] !== text) return NextResponse.redirect(new URL(`/${text}${search}`, request.url), 308);
  return NextResponse.rewrite(new URL(`/years/${text}${search}`, request.url));
}

/**
 * A real HTTP 404 for a bad or unknown show ID on the admin show page. With Cache Components a
 * page streams after its prerendered shell, so `notFound()` inside the page can only show the
 * not-found page with status 200. The proxy runs before the page renders, so it can set the status.
 *
 * Only a signed-in admin gets the 404. Anyone else passes through to the page, which sends them
 * to the sign-in page, so a signed-out request learns nothing about which shows exist. The proxy
 * only decides the status: the page still checks the sign-in itself.
 */
export async function proxy(request: NextRequest) {
  const period = periodResponse(request);
  if (period) return period;
  const address = await addressResponse(request);
  if (address) return address;
  const userId = await sessionUserId(request);
  const user = userId ? await findCurrentUser(userId) : null;
  if (user?.role !== "ADMIN") return NextResponse.next();
  const parts = request.nextUrl.pathname.split("/");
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
    "/admin/shows/:id/edit",
    "/admin/:kind(works|people|bands|places)/:id",
    "/admin/changes/pending/:id",
    "/admin/lists/:list",
    "/shows/:slug",
    "/songs/:slug",
    "/places/:slug",
    "/bands/:slug",
    "/people/:slug",
    "/event/:slug",
    "/song/:slug",
    "/venue/:slug",
    "/band/:slug",
    "/musician/:slug",
    "/hunter",
    "/blog",
    "/published-works",
    "/guides/deep-dives",
    "/guides/researchers",
    "/shows",
    "/years/:period",
    "/:period(\\d\\d\\d\\d[-0-9]*)",
  ] };
