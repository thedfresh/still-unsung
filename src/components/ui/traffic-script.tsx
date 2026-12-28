import { connection } from "next/server";
import { TRAFFIC_COUNT_NOTE, trafficScript } from "@/lib/traffic-count";

/**
 * The Umami script (HSA-54), drawn in the public frame of both servers and nowhere else: the admin
 * and sign-in pages have their own frame. It loads with `defer`, so it never blocks the page. The
 * query string is left out of what is reported (`data-exclude-search`), so the words typed in the
 * search box are never sent. The script respects the browser's "do not track" setting. With no site
 * ID set, it draws nothing.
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
