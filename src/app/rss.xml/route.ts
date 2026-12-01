import { connection } from "next/server";
import { buildEmptyFeed, siteBase } from "@/lib/rss";

/**
 * The old site's feed address, kept so a subscribed reader gets a valid feed, not an error.
 * The feed has no entries. It is redesigned after cutover.
 */
export async function GET(request: Request) {
  // The link uses the request's address, so the route must run at request time.
  await connection();
  return new Response(buildEmptyFeed(siteBase(request.url)), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
