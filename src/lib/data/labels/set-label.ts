import { isShown, type Shown } from "@/lib/data/visibility";

/** The name of the plain set type: a show's one main set. Public pages show no label for it. */
export const PLAIN_SET_NAME = "Set";

/**
 * A set's label on a public page: its set type's display name, else the type's name ("Second set",
 * "Encore"). Empty for the plain "Set" type: a plain set shows no label (HSA-554).
 */
export function setLabelOf(setType: { name: string; displayName: string | null }): string {
  const label = setType.displayName || setType.name;
  return label === PLAIN_SET_NAME ? "" : label;
}

/**
 * The band a set was played by: the set's own band when it is public, else the show's band when it
 * is public, else null. The show page, its lineup and the song page's table all read it.
 */
export function bandOfSet<T extends Shown>(setBand: T | null | undefined, showBand: T | null | undefined): T | null {
  if (isShown(setBand)) return setBand;
  return isShown(showBand) ? showBand : null;
}
