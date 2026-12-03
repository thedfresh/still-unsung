import { pathFor } from "@/lib/data/addresses/paths";

/** A record named and linked: its label, and its path when it has a page. */
export interface RecordCard {
  label: string;
  href: string | null;
}

/**
 * The card of any record (architecture 2.5). The path is `pathFor` of the addresses module. A record
 * with no public name, or no slug, or a type with no page, gets a label and no path (item 47), so the
 * page shows plain text and never a dead link. Pure: the caller has read only public fields.
 */
export function recordCard(kind: string, record: { label: string | null; slug: string | null }, fallback = "Not public"): RecordCard {
  if (record.label === null) return { label: fallback, href: null };
  return { label: record.label, href: pathFor(kind, record.slug) };
}
