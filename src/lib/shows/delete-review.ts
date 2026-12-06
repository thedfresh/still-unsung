import type { ShowDeletePlan } from "@/lib/data/shows/delete-show";

/**
 * True when two reads of a show's delete review say the same: the same version, the same
 * refusal and the same list of what goes. The editor checks it just before it sends the delete
 * (HSA-393). If the review changed, the editor shows the new list and does not delete.
 */
export function sameDeleteReview(a: ShowDeletePlan, b: ShowDeletePlan): boolean {
  return a.rev === b.rev && a.refusal === b.refusal && a.stays === b.stays && a.goes.length === b.goes.length && a.goes.every((line, i) => line === b.goes[i]);
}
