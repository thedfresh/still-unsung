import { isShown, type Shown } from "@/lib/data/visibility";

/** A set's name: its set type's display name, else the type's name ("Set 1", "Encore"). */
export function setLabelOf(setType: { name: string; displayName: string | null }): string {
  return setType.displayName || setType.name;
}

/**
 * The band a set was played by: the set's own band when it is public, else the show's band when it
 * is public, else null. The show page, its lineup and the song page's table all read it.
 */
export function bandOfSet<T extends Shown>(setBand: T | null | undefined, showBand: T | null | undefined): T | null {
  if (isShown(setBand)) return setBand;
  return isShown(showBand) ? showBand : null;
}
