import { isHunterKey } from "@/lib/people/hunter";
import { differInVisibility } from "@/lib/visibility/same-visibility";

/**
 * The record types that two records of can be merged into one (architecture 3.1, `merge`): the
 * catalogue records that other records point at. A part of a show or a work has no merge: it is
 * moved or deleted. Pure, so the edit check and the builder read one list.
 */
export const MERGEABLE_TYPES: readonly string[] = ["Show", "Place", "Band", "Person", "Work", "Source", "Subject"];

export function isMergeable(type: string): boolean {
  return MERGEABLE_TYPES.includes(type);
}

/** Why one record may not be merged into another, or null when it may. Both rows are the stored ones. */
export function mergeRefusal(type: string, loser: Record<string, unknown> | null, survivor: Record<string, unknown> | null, loserId: number, survivorId: number): string | null {
  if (!isMergeable(type)) return `A ${type} record cannot be merged. Only these can: ${MERGEABLE_TYPES.join(", ")}.`;
  if (loserId === survivorId) return "A record cannot be merged into itself.";
  if (!loser) return `${type} ${loserId} does not exist.`;
  if (!survivor) return `${type} ${survivorId} does not exist.`;
  if (differInVisibility(loser, survivor)) {
    return `One of the two records is public and the other is private. A merge could show private information to the public, or hide public information. Make both public or both private first, then merge.`;
  }
  if (type === "Person" && typeof loser.key === "string" && isHunterKey(loser.key)) return "Robert Hunter cannot be merged into another person: he is the survivor of any merge, never the record that goes. The counting rules and the import find him by his key.";
  return null;
}
