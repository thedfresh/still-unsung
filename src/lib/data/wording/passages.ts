/**
 * How the public show page names a passage (HSA-259): always by its opening words, never by a
 * code such as "V3", which no reader can decode (user, 2026-12-01). Pure: no database, no React.
 *
 * A passage's label is its opening words, or a plain label ("verse 2", "chorus") when no text is
 * known (data-model proposal, "Passages"). An old label can still be a code. For a code, the page
 * uses the opening line of the version's wording when that wording is marked shown (item 88), and
 * else the passage's role in words with its number ("verse 3").
 */
import type { PublicPassage } from "@/lib/data/public/show-types";

/** A short code: one to three letters with an optional number ("V3", "C", "CH2", "B1a"), or a bare number. */
const CODE = /^(?:[A-Za-z]{1,3}\s?\d{1,3}[a-z]?|[A-Za-z]{1,2}|\d{1,3})$/;

/** True when a label is a code rather than words. */
export function isPassageCode(label: string): boolean {
  return CODE.test(label.trim());
}

const ROLE: Record<NonNullable<PublicPassage["role"]>, string> = {
  VERSE: "verse",
  CHORUS: "chorus",
  REFRAIN: "refrain",
  BRIDGE: "bridge",
  OTHER: "passage",
};

/** The passage in words for a reader: its opening words, or its role and number. Never a code. */
export function passageWords(passage: PublicPassage): string {
  if (passage.label === null) return "a passage that is not public";
  const label = passage.label.trim();
  if (!isPassageCode(label)) return label;
  if (passage.shownWording) return passage.shownWording;
  const number = label.match(/\d+/)?.[0];
  const role = passage.role ? ROLE[passage.role] : "passage";
  return number && passage.role !== "CHORUS" && passage.role !== "REFRAIN" ? `${role} ${number}` : role;
}

const PLAIN_LABEL = /^(?:verse|chorus|refrain|bridge|passage|intro|outro)\b/i;

/** True when `passageWords` gives the passage's opening words, not a plain label such as "verse 3". */
export function isOpeningWords(passage: PublicPassage): boolean {
  if (passage.label === null) return false;
  if (isPassageCode(passage.label)) return passage.shownWording !== null;
  return !PLAIN_LABEL.test(passage.label.trim());
}

/** True when the passage is a chorus or a refrain: repeating it is the song's shape, not a change. */
export function isRefrain(passage: PublicPassage): boolean {
  return passage.role === "CHORUS" || passage.role === "REFRAIN";
}

/** A version in a pick list: its name and whether it is the tune or the words (item 67). */
export function versionChoiceLabel(version: { name: string; versionOf: "WORDS" | "TUNE" }): string {
  return `${version.name} (${version.versionOf === "TUNE" ? "tune" : "words"})`;
}

/** What a version is of, in words: "words" or "tune" (HSA-369). */
export function versionOfWords(versionOf: "WORDS" | "TUNE"): string {
  return versionOf === "TUNE" ? "tune" : "words";
}

/** Where a version's words are taken from, in words (rule 27, HSA-369); null when not known. */
export function wordsFromWords(wordsFrom: "BOOK" | "PERFORMANCES" | "" | null): string | null {
  if (wordsFrom === "BOOK") return "a book";
  if (wordsFrom === "PERFORMANCES") return "his performances";
  return null;
}

/**
 * Why a version cannot be deleted: what uses it, in words; null when nothing does. The editor's
 * reason and the save's refusal (rule 33) both say it (HSA-369).
 */
export function versionInUseWords(uses: { rows: number; places: number; variants: number }): string | null {
  const count = (n: number, one: string) => (n === 0 ? [] : [`${n} ${n === 1 ? one : `${one}s`}`]);
  const parts = [...count(uses.rows, "row"), ...count(uses.places, "place"), ...count(uses.variants, "variant")];
  if (parts.length === 0) return null;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `It cannot be deleted while it is used by ${list}.`;
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The choices of a version's kind, as the lyric page's buttons name them: "Words", "Tune". One phrasing with `versionOfWords`. */
export const VERSION_OF_OPTIONS: ReadonlyArray<readonly ["WORDS" | "TUNE", string]> = (["WORDS", "TUNE"] as const).map((kind) => [kind, sentence(versionOfWords(kind))] as const);

/** The choices of where a version's words are taken from: "Not known", "A book", "His performances". One phrasing with `wordsFromWords`. */
export const WORDS_FROM_OPTIONS: ReadonlyArray<readonly ["" | "BOOK" | "PERFORMANCES", string]> = [
  ["", "Not known"],
  ...(["BOOK", "PERFORMANCES"] as const).map((from) => [from, sentence(wordsFromWords(from) ?? "")] as const),
];

/** Where a variant is used, by the count of shows whose rows tick it: "used at no show", "used at 3 shows" (HSA-368). */
export function usedAtWords(showCount: number): string {
  if (showCount === 0) return "used at no show";
  return `used at ${showCount} ${showCount === 1 ? "show" : "shows"}`;
}

/** The part a vocal entry covers, in words: its passage, else its description. Null for the whole row. */
export function vocalScopeWords(vocal: { passage: PublicPassage | null; scopeNote: string | null }): string | null {
  if (vocal.passage) return passageWords(vocal.passage);
  return vocal.scopeNote?.trim() || null;
}

/** A part-only vocal in words, for a reader: "lead on the bridge". The opening words of a passage show in quotes. */
export function partVocalWords(vocal: { role: string; passage: PublicPassage | null; scopeNote: string | null }): string {
  const role = vocal.role.toLowerCase();
  const scope = vocalScopeWords(vocal);
  if (scope === null) return role;
  return vocal.passage && isOpeningWords(vocal.passage) ? `${role} on “${scope}”` : `${role} on the ${scope}`;
}
