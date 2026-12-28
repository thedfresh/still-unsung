/**
 * The site's one citation form (HSA-653): `"Ripple." StillUnsung. https://…/songs/ripple. Accessed
 * December 27, 2026.` The "Cite this page" block, its Copy button, the markdown copies and the
 * example on the credits page all use this form; no other form of a site citation stays.
 * The date is the day the reader opened the page, not a change date.
 */

/** The server's own day is the day in this zone; a browser with JavaScript uses the reader's zone. */
export const SERVER_ZONE = "America/New_York";

/** A day as ISO `YYYY-MM-DD` in the zone given; with no zone, the reader's own zone. */
export function dayIso(at: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** An ISO day in words: `December 27, 2026`. */
export function dayWords(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
}

/** A title inside the citation's own double quotes: double quotes in the title become single quotes. */
export function quotedTitle(title: string): string {
  const inner = title.replace(/[“”"]/g, "'");
  return `"${/[.?!]$/.test(inner) ? inner : `${inner}.`}"`;
}

/** The text before the day: `"Ripple." StillUnsung. https://…/songs/ripple. Accessed `. */
export function citationLead(page: { title: string; url: string; siteName: string }): string {
  return `${quotedTitle(page.title)} ${page.siteName}. ${page.url}. Accessed `;
}

/** The whole citation, for the day `accessedIso` (an ISO day). */
export function siteCitation(page: { title: string; url: string; siteName: string; accessedIso: string }): string {
  return `${citationLead(page)}${dayWords(page.accessedIso)}.`;
}
