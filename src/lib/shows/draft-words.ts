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
/**
 * How a lineup entry counts (`memberOverride`, HSA-354): the editor's select and the review both
 * read these words. Null is the default: member or guest by the band's dates.
 */
export const COUNTS_AS: ReadonlyArray<readonly [string, string]> = [
  ["", "By band dates"],
  ["MEMBER", "Member"],
  ["GUEST", "Guest"],
];
export const countsAsWords = (value: string | null): string => COUNTS_AS.find(([v]) => v === (value ?? ""))?.[1] ?? value ?? "";
export const yesNo = (value: boolean) => (value ? "Yes" : "No");
/** Who sees a record, for its public mark: "Public" or "Private". */
export const whoSees = (publicMark: boolean) => (publicMark ? "Public" : "Private");
/** The review lines of a record's page text and public mark, in the order of its record footer. */
export const pageRows = (fields: { pageText: string; publicMark: boolean }): Array<[string, string | null]> => [
  ["Page text", fields.pageText.trim() === "" ? null : fields.pageText.trim()],
  ["Who sees it", whoSees(fields.publicMark)],
];
/** The page rows of a record before and after, for `diffLines`. */
export const pageDiff = (before: { pageText: string; publicMark: boolean }, after: { pageText: string; publicMark: boolean }): Array<[string, string | null, string | null]> => {
  const now = pageRows(after);
  return pageRows(before).map(([field, value], i) => [field, value, now[i][1]]);
};

/** The lines whose before and after differ. */
export function diffLines(rows: Array<[string, string | null, string | null]>): ChangeLine[] {
  return rows.filter(([, before, after]) => before !== after).map(([field, before, after]) => ({ field, before, after }));
}
