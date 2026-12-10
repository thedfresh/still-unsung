import { slugProblem } from "@/lib/data/addresses/slugs";
import type { SlugFields } from "./edit-types";

/**
 * The slug column of an editor's update (item 175): the typed slug, checked for its form with the
 * same rule as the save (`slugProblem`). Whether it is free is the save's check. A draft with no
 * slug field (kept from before the field), or an empty one, sends none: the save then keeps the
 * stored slug, or follows the name when the name changes. Pure: no database, no React.
 */
export function slugValue(fields: SlugFields, problems: string[]): { slug?: string } {
  const slug = fields.slug?.trim() ?? "";
  if (slug === "") return {};
  const problem = slugProblem(slug);
  if (problem) problems.push(problem);
  return { slug };
}
