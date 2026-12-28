import { connection } from "next/server";
import { TRAFFIC_COUNT_NOTE, trafficScript } from "@/lib/traffic-count";

/**
 * The Umami script (HSA-54), drawn in the public frame of both servers and nowhere else: the admin
 * and sign-in pages have their own frame, and the 404 page draws it with `counted={false}`. It loads
 * with `defer`, so it never blocks the page. The query string is left out of the page views
 * (`data-exclude-search`). The words of a public search go only in the `search` event
 * (`src/lib/search-event.ts`). The script loads from `cloud.umami.is` and posts to
 * `gateway.umami.is`. It respects the browser's "do not track" setting. With no site ID set, it
 * draws nothing.
 */
export async function TrafficScript() {
  await connection(); // The setting is read at request time, never baked into the build.
  const script = trafficScript();
  if (!script) return null;
  return <script defer src={script.src} data-website-id={script.websiteId} data-exclude-search="true" data-do-not-track="true" />;
}

/** The credits page's sentence about the count; nothing when the script is off. */
export async function TrafficNote() {
  await connection();
  return trafficScript() ? <p className="text-body">{TRAFFIC_COUNT_NOTE}</p> : null;
}
