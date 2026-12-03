/**
 * The path of a record (HSA-298, architecture 2.6): the one place that builds it. A record has one
 * path, built from its stored slug. Pure: no database, so a component may import it.
 */

/** The record types that have a public path family, and the family of each. */
export const FAMILIES = {
  Show: "/shows",
  Work: "/songs",
  Place: "/places",
  Band: "/bands",
  Person: "/people",
  Source: "/sources",
  GuidePage: "/guides",
} as const;

export type AddressKind = keyof typeof FAMILIES;

/** True when the text names a record type that has a path family. */
export function hasFamily(kind: string): kind is AddressKind {
  return Object.hasOwn(FAMILIES, kind);
}

/** The guide pages that live at a fixed address at the root instead of under `/guides/` (architecture 2.6, P17). */
export const ROOT_GUIDE_SLUGS: ReadonlySet<string> = new Set(["about", "credits"]);

/** The path of a record, or null when its type has no family or the record has no slug. */
export function pathFor(kind: string, slug: string | null | undefined): string | null {
  if (kind === "GuidePage" && slug && ROOT_GUIDE_SLUGS.has(slug)) return `/${slug}`;
  return hasFamily(kind) && slug ? `${FAMILIES[kind]}/${slug}` : null;
}

/** The full address of a path: the site's origin (`siteOrigin`, `src/lib/site-url.ts`) and the path. */
export function urlFor(path: string, origin: string): string {
  return `${origin.replace(/\/+$/, "")}${path}`;
}
