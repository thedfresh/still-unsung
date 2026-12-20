/**
 * The tracking keys that other sites and mail add to an address (plan log, 2026-12-20). A page
 * ignores them: they never choose a view, and the plain server picks the same stored page with or
 * without them. No redirect: the address bar keeps them. Pure: no database, no React.
 */

/** Keys that start with one of these (`utm_source`, `utm_medium`, …). */
const TRACKING_PREFIXES = ["utm_"];

/** Single keys. */
const TRACKING_KEYS = new Set(["fbclid", "gclid", "mc_cid", "mc_eid", "ref"]);

/** True when an address key is a tracking key. */
export function isTrackingKey(key: string): boolean {
  const lower = key.toLowerCase();
  return TRACKING_KEYS.has(lower) || TRACKING_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

/** The address's query without its tracking keys; the other keys keep their order and values. */
export function withoutTracking(search: URLSearchParams): URLSearchParams {
  return new URLSearchParams([...search].filter(([key]) => !isTrackingKey(key)));
}
