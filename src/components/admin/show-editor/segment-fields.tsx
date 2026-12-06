/** The show editor's segment choice lists: delivery and extent, with their short labels. */

/** The editor's delivery choices: short labels, so the row of buttons fits one line (HSA-350). Empty is the work's default. */
export const DELIVERY = [
  ["", "Work default (sung)"],
  ["SUNG", "Sung"],
  ["SUNG_A_CAPPELLA", "A cappella"],
  ["PLAYED", "Played"],
  ["SPOKEN", "Spoken"],
  ["RECORDING_PLAYED", "Recording played"],
] as const;

/** The delivery choices for a work: the first names the work's own default, "Work default (spoken)". */
export function deliveryChoices(workDefault: string | null | undefined): ReadonlyArray<readonly [string, string]> {
  const own = DELIVERY.find(([value]) => value !== "" && value === workDefault);
  if (!own) return DELIVERY;
  return [["", `Work default (${own[1].toLowerCase()})`], ...DELIVERY.slice(1)];
}

export const EXTENT = [
  ["COMPLETE", "Complete"],
  ["PARTIAL", "Partial"],
  ["FRAGMENT", "Fragment"],
  ["ABORTED", "Aborted (stopped and not finished)"],
] as const;
