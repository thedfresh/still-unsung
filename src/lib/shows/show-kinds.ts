/**
 * The kinds of show the shows page can include, leave out or list alone (HSA-592): studio
 * sessions and interviews (the show's type, `showTypeKind`) and spoken word (data-model item 195:
 * every public set of the show is a Reading set; a show with no public set is not spoken word).
 * A show can be of more than one kind: a studio session made of Reading sets is both. Pure: no
 * database, no React.
 *
 * The rule, the same in the browser and on the server:
 * - "Leave out" wins: a show of a kind left out never lists.
 * - With one or more kinds on "Only", a show lists when it is of at least one of them.
 * - Otherwise every show lists.
 */

/** One kind's choice: include it (the default), leave it out, or list only it. */
export type KindChoice = "in" | "out" | "only";

/** The three kinds, in the form's order. */
export const KIND_KEYS = ["studio", "interviews", "spoken"] as const;
export type KindKey = (typeof KIND_KEYS)[number];

/** Each kind's choice. */
export type KindChoices = Record<KindKey, KindChoice>;

/** Every kind included: the default. */
export const ALL_KINDS: KindChoices = { studio: "in", interviews: "in", spoken: "in" };

/** The kinds a show is of. */
export interface ShowKinds {
  studio: boolean;
  interviews: boolean;
  spoken: boolean;
}

/** The set type of a reading: a show whose every public set is one is spoken word (item 195). */
export const READING_SET_TYPE = "Reading";

/** True when the show's public sets make it spoken word: at least one, and every one a Reading set. */
export function isSpokenWord(setTypeNames: readonly string[]): boolean {
  return setTypeNames.length > 0 && setTypeNames.every((name) => name === READING_SET_TYPE);
}

/** A kind's choice from the address: "out" (or "0", the old switch's off), "only", else "in". */
export function parseKindChoice(text: string | undefined): KindChoice {
  const value = text?.trim();
  if (value === "out" || value === "0") return "out";
  if (value === "only") return "only";
  return "in";
}

/** True when the show passes the kind choices. */
export function kindPasses(show: ShowKinds, choices: KindChoices): boolean {
  if (KIND_KEYS.some((key) => choices[key] === "out" && show[key])) return false;
  const only = KIND_KEYS.filter((key) => choices[key] === "only");
  return only.length === 0 || only.some((key) => show[key]);
}

/** True when no kind is turned from "in". */
export function allKindsIn(choices: KindChoices): boolean {
  return KIND_KEYS.every((key) => choices[key] === "in");
}

/** The kinds' names, for the form and the chips. */
export const KIND_NAMES: Record<KindKey, { label: string; plural: string }> = {
  studio: { label: "Studio sessions", plural: "studio sessions" },
  interviews: { label: "Interviews", plural: "interviews" },
  spoken: { label: "Spoken word", plural: "spoken word" },
};

/** A kind's choice in words, for its chip: "Only interviews", "No studio sessions". Empty for "in". */
export function kindChipWords(key: KindKey, choice: KindChoice): string {
  if (choice === "in") return "";
  return `${choice === "only" ? "Only" : "No"} ${KIND_NAMES[key].plural}`;
}

/** The three choices in the form's order, with their words. */
export const KIND_CHOICES: { value: KindChoice; label: string }[] = [
  { value: "in", label: "Include" },
  { value: "out", label: "Leave out" },
  { value: "only", label: "Only" },
];
