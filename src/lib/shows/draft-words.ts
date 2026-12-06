import { pageRows } from "@/lib/changes/draft-change";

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
/** The page rows of a record before and after, for `diffLines`. */
export const pageDiff = (before: { pageText: string; publicMark: boolean }, after: { pageText: string; publicMark: boolean }): Array<[string, string | null, string | null]> => {
  const now = pageRows(after);
  return pageRows(before).map(([field, value], i) => [field, value, now[i][1]]);
};
