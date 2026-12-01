import type { ChangeLine } from "./draft";

/** Plain words for the values in a review, and the lines that compare two values. */
const WORDS: Record<string, string> = {
  TOOK_PLACE: "Took place",
  CANCELED: "Canceled",
  SPURIOUS: "Spurious (never happened)",
  UNKNOWN: "Not known",
  HEADLINER: "Headliner",
  OPENER: "Opener",
  CO_BILL: "Co-bill",
  CONFIRMED: "Confirmed",
  PROBABLE: "Probable",
  POSSIBLE: "Possible",
  SUNG: "Sung",
  SUNG_A_CAPPELLA: "Sung a cappella",
  PLAYED: "Played, no words",
  SPOKEN: "Spoken",
  RECORDING_PLAYED: "A recording played",
  COMPLETE: "Complete",
  PARTIAL: "Partial",
  FRAGMENT: "Fragment",
  ABORTED: "Aborted",
};

export const word = (value: string | null | undefined): string | null => (value === null || value === undefined || value === "" ? null : (WORDS[value] ?? value));
export const yesNo = (value: boolean) => (value ? "Yes" : "No");

/** The lines whose before and after differ. */
export function diffLines(rows: Array<[string, string | null, string | null]>): ChangeLine[] {
  return rows.filter(([, before, after]) => before !== after).map(([field, before, after]) => ({ field, before, after }));
}
