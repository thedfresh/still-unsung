import { pathFor } from "@/lib/data/addresses/paths";

/** A record named and linked: its label, and its path when it has a page. */
export interface RecordCard {
  label: string;
  href: string | null;
}

/**
 * The card of any record. The path is `pathFor` of the addresses module. A record
 * with no public name, or no slug, or a type with no page, gets a label and no path (item 47), so the
 * page shows plain text and never a dead link. Pure: the caller has read only public fields.
 */
export function recordCard(kind: string, record: { label: string | null; slug: string | null }, fallback = "Not public"): RecordCard {
  if (record.label === null) return { label: fallback, href: null };
  return { label: record.label, href: pathFor(kind, record.slug) };
}

/**
 * Where a show's place line links in a list of shows (user, 2026-12-23): the page of the show's
 * most specific place, which is the first part of the line that has a page (the venue, or the
 * town when no venue is known). Null when no part has a page, or when that page is the one the
 * list is on (`currentSlug`).
 */
export function placeLineHref(line: readonly { name: string; slug: string | null }[], currentSlug?: string): string | null {
  const target = line.find((part) => part.slug);
  if (!target || target.slug === currentSlug) return null;
  return recordCard("Place", { label: target.name, slug: target.slug }).href;
}
