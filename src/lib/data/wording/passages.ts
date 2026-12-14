/**
 * How the public show page names a passage (HSA-259): always by its opening words, never by a
 * code such as "V3", which no reader can decode (user, 2026-12-01). Pure: no database, no React.
 *
 * A passage's label is its opening words, or a plain label ("verse 2", "chorus") when no text is
 * known (data-model proposal, "Passages"). An old label can still be a code. For a code, the page
 * uses the opening line of the version's wording when that wording is marked shown (item 88), and
 * else the passage's role in words with its number ("verse 3").
 */
import type { PerformanceTag } from "@/lib/data/counting/plays";
import type { PassageState } from "@/lib/data/progress/rules";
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

/** A role as a label starts: "verse", "chorus", "refrain", "bridge" (HSA-370, `proposeLabels`). */
export const roleWords = (role: "VERSE" | "CHORUS" | "REFRAIN" | "BRIDGE"): string => ROLE[role];

/** The choices of a passage's role on the lyric page: not set, then the five roles (HSA-370). */
export const PASSAGE_ROLE_OPTIONS: ReadonlyArray<readonly ["" | NonNullable<PublicPassage["role"]>, string]> = [
  ["", "not set"],
  ["VERSE", "verse"],
  ["CHORUS", "chorus"],
  ["REFRAIN", "refrain"],
  ["BRIDGE", "bridge"],
  ["OTHER", "other"],
];

/**
 * The labels that change, in words, for the review (HSA-370): a run of numbered labels of one role
 * that all move by the same step reads as one, "verse 7 to verse 12 become verse 6 to verse 11";
 * any other change reads "chorus becomes chorus 1". Runs are joined by "; ".
 */
export function relabelWords(relabels: ReadonlyArray<{ from: string; to: string }>): string {
  const numbered = (label: string) => label.trim().match(/^(.*\S)\s+(\d+)$/);
  const runs: Array<Array<{ from: string; to: string }>> = [];
  for (const relabel of relabels) {
    const run = runs.at(-1);
    const last = run?.at(-1);
    const [a, b, c, d] = [last && numbered(last.from), last && numbered(last.to), numbered(relabel.from), numbered(relabel.to)];
    const follows = a && b && c && d && a[1] === c[1] && b[1] === d[1] && Number(c[2]) === Number(a[2]) + 1 && Number(d[2]) === Number(b[2]) + 1;
    if (run && follows) run.push(relabel);
    else runs.push([relabel]);
  }
  return runs
    .map((run) => (run.length === 1 ? `${run[0].from} becomes ${run[0].to}` : `${run[0].from} to ${run.at(-1)!.from} become ${run[0].to} to ${run.at(-1)!.to}`))
    .join("; ");
}

/** The refusal of a proposed label that a passage not sung in the standard version still holds (HSA-370). */
export const labelClashWords = (label: string): string => `${label} is still the label of a passage not sung in the standard version. Delete that passage or give it another label.`;

/** Save rule 34's refusal: passage `second` takes the label of passage `first` in the same work (HSA-370). */
export const passageLabelClashWords = (label: string): string =>
  `Two passages of one work both have the label "${label}". Give one of them another label.`;

/**
 * Save rule 13's refusal: a rendition's "which time" is an entry of another passage than the
 * rendition's own (HSA-372). It names the row by its row line (`rowLine`: the show date, the band,
 * the set and the row) and the passage by its label, never by record IDs (HSA-394).
 */
export const renditionTimeWords = (row: string, passage: string): string =>
  `A rendition of "${passage}" on ${row} names a time of another passage. Choose a time of "${passage}", or clear it.`;

/** How a row uses a passage, as the lyric page's "Where it is used" names it, by the type of the linking record (HSA-370). */
export const PASSAGE_USE_LABELS: ReadonlyArray<readonly [string, string]> = [
  ["PortionEntry", "Passages covered"],
  ["Rendition", "Renditions"],
  ["VocalEntry", "Sung by"],
  ["Appearance", "Heard as a motif"],
];

/** A passage's credits in words, for "Where it is used": "1 credit", "3 credits". */
export const creditCountWords = (count: number): string => `${count} ${count === 1 ? "credit" : "credits"}`;

/**
 * The start of the refusal to delete a passage that rows use (rule 32, HSA-367): the passage's name,
 * then the count. The save's refusal and the lyric page's greyed-out delete both say it (HSA-370).
 */
export function passageInUseHead(name: string, rowCount: number): string {
  return `${name} cannot be deleted. ${rowCount === 1 ? "1 row uses it" : `${rowCount} rows use it`}:`;
}

/** A passage named as the save names it in a refusal: `Passage "verse 1"`. */
export const passageRecordName = (label: string): string => `Passage "${label}"`;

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

/** A place of a version in plain words (HSA-455): its passage and its position, "Chorus, part 3"; "part 3" when it has no passage yet. */
export function partWords(number: number, passage: string | null): string {
  return passage ? `${passage}, part ${number}` : `part ${number}`;
}

/** `partWords` at the start of a line or title: "Chorus, part 3" (the passage keeps its own case); "Part 3" when it has no passage yet. */
export function partTitleWords(number: number, passage: string | null): string {
  return passage ? partWords(number, passage) : `Part ${number}`;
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
  return inUseWords([
    [uses.rows, "row"],
    [uses.places, "place"],
    [uses.variants, "variant"],
  ]);
}

/**
 * Why the lyric page cannot delete a passage that no row uses (HSA-370): the places of the draft,
 * the variants and the credits that hold it; null when nothing does. Rows are rule 32's: `passageInUseHead`.
 */
export function passageInUseWords(uses: { places: number; variants: number; credits: number }): string | null {
  return inUseWords([
    [uses.places, "place"],
    [uses.variants, "variant"],
    [uses.credits, "credit"],
  ]);
}

function inUseWords(counts: Array<[number, string]>): string | null {
  const parts = counts.flatMap(([n, one]) => (n === 0 ? [] : [`${n} ${n === 1 ? one : `${one}s`}`]));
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

/** How a variant treats a passage, as the lyric page's buttons and its review name it (HSA-371). */
export const PASSAGE_CHANGE_OPTIONS: ReadonlyArray<readonly ["CHANGED" | "ADDED" | "LEFT_OUT", string]> = [
  ["CHANGED", "Changed"],
  ["ADDED", "Added"],
  ["LEFT_OUT", "Left out"],
];

/** A count of rows: "1 row", "2 rows". */
const rowsWords = (count: number): string => `${count} ${count === 1 ? "row" : "rows"}`;

/**
 * Why a variant's version is locked on the lyric page (HSA-371, rule 29): it moves only while no
 * row ticks it. Null when no row does.
 */
export function variantMoveLockWords(rowCount: number): string | null {
  if (rowCount === 0) return null;
  return `It can move to another words version only while no row uses it. ${rowsWords(rowCount)} ${rowCount === 1 ? "uses" : "use"} it.`;
}

/**
 * Save rule 29's refusal (HSA-367, HSA-374): a variant that rows tick keeps its version. The rows
 * follow, one per line, then what to do. One count of rows with `variantMoveLockWords`.
 */
export function variantMoveRefusal(variantId: number, rowLines: readonly string[]): string {
  const count = rowLines.length;
  return `Variant ${variantId} cannot move to another version: ${rowsWords(count)} ${count === 1 ? "ticks" : "tick"} it.\n${rowLines.join("\n")}\nUntick it on those rows first.`;
}

/** A variant named as the save names it in a refusal: `Variant "Test change"`. */
export const variantRecordName = (name: string): string => `Variant "${name}"`;

/** The start of the refusal to delete a variant that rows tick (HSA-371): the save's refusal and the lyric page's greyed-out delete both say it. */
export function variantInUseHead(name: string, rowCount: number): string {
  return `${name} cannot be deleted. ${rowsWords(rowCount)} ${rowCount === 1 ? "ticks" : "tick"} it:`;
}

/** A row's renditions, counted for its chip (HSA-372): "1 rendition", "2 renditions". */
export const renditionCountWords = (count: number): string => `${count} ${count === 1 ? "rendition" : "renditions"}`;

/** The words-sung switch's three states (item 190), in its own words: "Sung", "Not heard", "Not sung". */
export const PASSAGE_STATE_WORDS: Readonly<Record<PassageState, string>> = { sung: "Sung", notHeard: "Not heard", notSung: "Not sung" };

/**
 * The squares of a song's performance in words (HSA-535), for a screen reader and the tooltip:
 * "2 sung, 1 not heard, 2 not sung", in the switch's words; "no words version" for none.
 */
export function passageSquaresWords(states: readonly PassageState[] | null): string {
  if (states === null) return "no words version";
  if (states.length === 0) return "the words version lists no passages";
  return (["sung", "notHeard", "notSung"] as const)
    .map((state) => [state, states.filter((one) => one === state).length] as const)
    .filter(([, count]) => count > 0)
    .map(([state, count]) => `${count} ${PASSAGE_STATE_WORDS[state].toLowerCase()}`)
    .join(", ");
}

/** The most places a performance row shows as squares (HSA-535); with more, it says "12 of 30 sung". */
export const SQUARES_SHOWN_UP_TO = 20;

/** The squares in a few words, for a row with too many to draw: "12 of 30 sung". */
export function squaresSummaryWords(states: readonly PassageState[]): string {
  return `${states.filter((state) => state === "sung").length} of ${states.length} sung`;
}

/** The heading of a song's performance list (HSA-535), with its row count: "Every performance · 5". */
export const everyPerformanceWords = (rows: number): string => `Every performance · ${rows}`;

/** The changed dot of a performance row whose show holds an unsaved draft (HSA-535). */
export const UNSAVED_SHOW_WORDS = "Unsaved changes in this show";

/** Why a performance row's tag, or its "order" mark, is there (HSA-535): the tooltip. */
export function performanceTagNote(tag: PerformanceTag | "order"): string {
  if (tag === "private") return "Not in Played at: readers do not see this show.";
  if (tag === "fragment") return "Not in Played at: a fragment is heard, not played.";
  if (tag === "not counted") return "Not in Played at: the count leaves it out (another row of this show, a soundcheck or a studio session).";
  return "The passages leave the words version's order (a repeated chorus): the panel shows them as an ordered list.";
}

/** The words of a passage covered: sung, or sung but not heard. */
export const coveredWords = (notHeard: boolean): string => PASSAGE_STATE_WORDS[notHeard ? "notHeard" : "sung"];

/** Which time a passage listed more than once was sung, for a rendition (HSA-372): "1st time", "2nd time", "11th time". */
export function whichTimeWords(time: number): string {
  const teen = time % 100 >= 11 && time % 100 <= 13;
  const suffix = teen ? "th" : (["th", "st", "nd", "rd"][time % 10] ?? "th");
  return `${time}${suffix} time`;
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

/** Why the words version cannot change while the row ticks a variant of it (HSA-372, rule 28). */
export const WORDS_VERSION_LOCKED = "To change the words version, untick its variants used first.";

/** The review's error for a new passage on a row with no work (HSA-372). */
export const NEW_PASSAGE_NEEDS_WORK = "Pick the row's work first: a new passage belongs to a work.";

/** The review's error for a rendition with no description (HSA-372). */
export const RENDITION_NEEDS_DESCRIPTION = "A rendition needs a description: say in a few words what changed.";

/** Why variant lines that take each other's passages cannot save in one step (HSA-374): the save changes a record once. */
export const SWAP_REFUSAL =
  "These lines take each other's passages. A variant names a passage once, and the save changes a line once. Move one line to a passage the variant does not name and save; then move the other line, and the first one again.";
