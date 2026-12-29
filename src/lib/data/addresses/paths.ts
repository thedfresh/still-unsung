/**
 * The path of a record (HSA-298): the one place that builds it. A record has one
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

/**
 * The guide pages that live at a fixed address at the root instead of under `/guides/`, each with
 * its address. The `tapes-wanted` guide page is the introduction of `/tapes` (HSA-627, HSA-666).
 */
export const ROOT_GUIDE_PATHS: ReadonlyMap<string, string> = new Map([
  ["about", "/about"],
  ["credits", "/credits"],
  ["tapes-wanted", "/tapes"],
]);

/**
 * The record types whose public page is built (HSA-43). The one list: a link to any other type
 * renders as plain text, and the link follows when the type is added here, with no data change.
 */
export const BUILT_KINDS: readonly AddressKind[] = ["Show", "Work", "Place", "Band", "Person", "GuidePage"];

/** The guide page whose text is the welcome at the top of the home page: its address is the home page. */
const HOME_GUIDE_SLUG = "home";

/** The address of a record of any type with a path family, built or not; null with no family or no slug. For old paths and redirects only: a link uses `pathFor`. */
export function addressOf(kind: string, slug: string | null | undefined): string | null {
  if (kind === "GuidePage" && slug === HOME_GUIDE_SLUG) return "/";
  const root = kind === "GuidePage" && slug ? ROOT_GUIDE_PATHS.get(slug) : undefined;
  if (root) return root;
  return hasFamily(kind) && slug ? `${FAMILIES[kind]}/${slug}` : null;
}

/** The path to link a record at, or null when its page is not built (`BUILT_KINDS`) or the record has no slug. */
export function pathFor(kind: string, slug: string | null | undefined): string | null {
  return (BUILT_KINDS as readonly string[]).includes(kind) ? addressOf(kind, slug) : null;
}

/** The full address of a path: the site's origin (`siteOrigin`, `src/lib/site-url.ts`) and the path. */
export function urlFor(path: string, origin: string): string {
  return `${origin.replace(/\/+$/, "")}${path}`;
}
