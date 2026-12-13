/**
 * How sure we are of a fact: the schema's `Certainty`, as every admin editor words it. One list,
 * one wording ("Not known" for UNKNOWN). The values are the schema's enum.
 */
export const CERTAINTY = [
  ["CONFIRMED", "Confirmed"],
  ["PROBABLE", "Probable"],
  ["POSSIBLE", "Possible"],
  ["UNKNOWN", "Not known"],
] as const;

/** The same list, as the mutable pairs a select takes. */
export const CERTAINTY_OPTIONS: Array<[string, string]> = CERTAINTY.map(([value, word]) => [value, word]);

/** The word of a stored value; an unknown value reads as itself. */
export const certaintyWord = (value: string): string => CERTAINTY.find(([v]) => v === value)?.[1] ?? value;

/** True for every level but "Confirmed": the fact carries a doubt the editor must show. */
export const isDoubt = (value: string): boolean => value !== "CONFIRMED";
