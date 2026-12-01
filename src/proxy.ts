import { NextResponse, type NextRequest } from "next/server";
import { createClosedAdapter } from "@/lib/data/auth-adapter";
import { changesetExists } from "@/lib/data/changes/pending";
import { publicBandExists } from "@/lib/data/public/band";
import { publicPersonExists } from "@/lib/data/public/person";
import { publicPlaceExists } from "@/lib/data/public/place";
import { publicShowExists } from "@/lib/data/public/show";
import { publicWorkExists } from "@/lib/data/public/work";
import { entityExists } from "@/lib/data/entity-lists";
import { showExists } from "@/lib/data/shows/review";
import { findCurrentUser } from "@/lib/data/users";
import { parseId } from "@/lib/ids";
import { entityKindOf } from "@/lib/entity-lists";
import { listConfigBySlug } from "@/lib/lists/config";
import { parsePeriod, periodText } from "@/lib/shows/period";
import { periodRedirect } from "@/lib/shows/show-list";
import { isRetiredView, showViewHref } from "@/lib/shows/show-views";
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

/** The slug in a public path such as `/songs/<slug>`, or "" when the escape is malformed. */
function slugOf(request: NextRequest): string {
  try {
    return decodeURIComponent(request.nextUrl.pathname.split("/")[2] ?? "");
  } catch {
    // A malformed escape is not a slug: it falls through to the 404.
    return "";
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
  // The public song page: an unknown or private slug is a real 404 for everyone (HSA-252).
  if (request.nextUrl.pathname.startsWith("/songs/")) {
    const slug = slugOf(request);
    if (slug && (await publicWorkExists(slug))) return NextResponse.next();
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }
  // The public place page: an unknown or private slug is a real 404 for everyone (HSA-253).
  if (request.nextUrl.pathname.startsWith("/places/")) {
    const slug = slugOf(request);
    if (slug && (await publicPlaceExists(slug))) return NextResponse.next();
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }
  // The public band page and person page: an unknown or private slug is a real 404 (HSA-254).
  if (request.nextUrl.pathname.startsWith("/bands/") || request.nextUrl.pathname.startsWith("/people/")) {
    const slug = slugOf(request);
    const exists = request.nextUrl.pathname.startsWith("/bands/") ? publicBandExists : publicPersonExists;
    if (slug && (await exists(slug))) return NextResponse.next();
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }
  // The public show page: an unknown or private slug is a real 404 for everyone.
  if (request.nextUrl.pathname.startsWith("/shows/")) {
    const slug = slugOf(request);
    if (slug && (await publicShowExists(slug))) {
      // The retired view answers with a permanent redirect to the plain address, the Show view.
      if (isRetiredView(request.nextUrl.searchParams.get("view"))) {
        return NextResponse.redirect(new URL(showViewHref(slug, "show"), request.url), 301);
      }
      return NextResponse.next();
    }
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }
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
    "/shows",
    "/years/:period",
    "/:period(\\d\\d\\d\\d[-0-9]*)",
  ] };
