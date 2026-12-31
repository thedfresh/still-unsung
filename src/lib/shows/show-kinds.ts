/**
 * The kinds of show the shows page can filter by (HSA-593): concerts, studio sessions, interviews
 * and spoken word. Studio sessions and interviews come from the show's type (`showTypeKind`);
 * spoken word follows data-model item 195 (every public set of the show is a Reading set; a show
 * with no public set is not spoken word). A concert is a show of none of the other three kinds.
 * A show can be of more than one kind: a studio session made of Reading sets is both. Pure: no
 * database, no React.
 *
 * The rule, the same in the browser and on the server: none ticked means every show; otherwise a
 * show lists when it is of at least one ticked kind.
 */

/** The four kinds, in the panel's order. */
export const KIND_KEYS = ["concerts", "studio", "interviews", "spoken"] as const;
export type KindKey = (typeof KIND_KEYS)[number];

/** The kinds a show is of, apart from concert: a concert is none of these. */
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

/** True when the show is of this kind. A concert is a show of no other kind. */
export function isOfKind(show: ShowKinds, key: KindKey): boolean {
  return key === "concerts" ? !show.studio && !show.interviews && !show.spoken : show[key];
}

/** True when the show passes the ticked kinds: none ticked passes every show. */
export function kindPasses(show: ShowKinds, ticked: readonly KindKey[]): boolean {
  return ticked.length === 0 || ticked.some((key) => isOfKind(show, key));
}

/** The ticked kinds in the panel's order, with no repeat. All four ticked is the same as none: every show. */
export function tidyKinds(ticked: readonly KindKey[]): KindKey[] {
  const out = KIND_KEYS.filter((key) => ticked.includes(key));
  return out.length === KIND_KEYS.length ? [] : out;
}

/** True for a `kind` value the list knows. */
export function isKindKey(value: string): value is KindKey {
  return (KIND_KEYS as readonly string[]).includes(value);
}

/** The `kind` values of an address: the known keys only. */
export function parseKinds(values: readonly string[]): KindKey[] {
  return tidyKinds(values.map((value) => value.trim()).filter(isKindKey));
}

/** An old kind choice (HSA-592): `studio=out` (or the older `studio=0`), `studio=only`, else in. */
type OldChoice = "in" | "out" | "only";

function oldChoice(text: string | undefined): OldChoice {
  const value = text?.trim();
  if (value === "out" || value === "0") return "out";
  if (value === "only") return "only";
  return "in";
}

/**
 * The ticked kinds of an old address (HSA-592: `studio`, `interviews`, `spoken`, each "out" or
 * "only"), so old links keep working. The kinds on "only" are ticked; with none on "only", every
 * kind not left out is ticked, concerts included. Each old key's last value decides.
 */
export function kindsOfOldAddress(old: { studio?: string; interviews?: string; spoken?: string }): KindKey[] {
  const choices = { studio: oldChoice(old.studio), interviews: oldChoice(old.interviews), spoken: oldChoice(old.spoken) };
  const keys = ["studio", "interviews", "spoken"] as const;
  const only = keys.filter((key) => choices[key] === "only");
  if (only.length > 0) return tidyKinds(only);
  const out = keys.filter((key) => choices[key] === "out");
  return out.length > 0 ? tidyKinds(KIND_KEYS.filter((key) => !(out as readonly string[]).includes(key))) : [];
}

/** Each kind's name, for its check box, its pill and its chip. */
export const KIND_NAMES: Record<KindKey, string> = {
  concerts: "Concerts",
  studio: "Studio sessions",
  interviews: "Interviews",
  spoken: "Spoken word",
};
