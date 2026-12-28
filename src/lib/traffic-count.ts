/**
 * Traffic counting with Umami (HSA-54). The one place that decides whether a page counts its
 * visits and how the script tag looks. Two settings, read at request time, never from code:
 * `UMAMI_WEBSITE_ID` (the site ID; with none, no page holds the script) and `UMAMI_SCRIPT_URL`
 * (the script address; default Umami's hosted script). No cookie is set. This file imports nothing.
 */
export const UMAMI_DEFAULT_SCRIPT_URL = "https://cloud.umami.is/script.js";

/** The sentence of the credits page. It shows only when the script is on. */
export const TRAFFIC_COUNT_NOTE = "We count visits, and the words typed in the search box, with Umami, an outside service. It sets no cookies.";

export interface TrafficScript {
  src: string;
  websiteId: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The script's attributes, or null when the site ID is unset or not an ID, or the address is not an https address. */
export function trafficScript(env: Record<string, string | undefined> = process.env): TrafficScript | null {
  const websiteId = env.UMAMI_WEBSITE_ID?.trim();
  if (!websiteId || !UUID.test(websiteId)) return null;
  const address = env.UMAMI_SCRIPT_URL?.trim() || UMAMI_DEFAULT_SCRIPT_URL;
  try {
    const url = new URL(address);
    if (url.protocol !== "https:") return null;
    return { src: url.href, websiteId };
  } catch {
    return null;
  }
}
