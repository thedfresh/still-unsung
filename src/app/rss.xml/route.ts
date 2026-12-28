import { connection } from "next/server";
import { readFeedDays } from "@/lib/data/public/updates-feed";
import { buildFeed, siteBase } from "@/lib/rss";
import { feedItems } from "@/lib/updates/updates-feed";

/**
 * The feed at `/rss.xml` (HSA-659): one entry for each finished day with a change of the five
 * listed types of the Recent updates page, newest first, 30 at most. The old hand-written entries
 * are dropped. The plain public server does not draw it: it sends the address on to Next.js.
 */
export async function GET(request: Request) {
  // The link uses the request's address, and the entries come from the database: run at request time.
  await connection();
  const base = siteBase(request.url);
  return new Response(buildFeed(base, feedItems(base, await readFeedDays())), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
