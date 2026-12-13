/**
 * How a promotion of variants into a new version reads (HSA-375): the plan that the MCP
 * `preview_action` `promote_variants` shows before the edits. Pure: no database, no React.
 */

import { passageRecordName, variantRecordName } from "./passages";

/** What a refusal reads from the records: a passage's label, a variant's name, a row's line. */
export interface PromotionNames {
  passage: (passageId: number) => string;
  variant: (variantId: number) => string;
  row: (segmentId: number) => string;
}

const rowName = (line: string) => `The row ${line}`;
const joined = (names: readonly string[]) => names.join(", ");

/** Every refusal of a promotion, in words: each names a record as `passageRecordName` and `variantRecordName` do. */
export const promotionRefusal = {
  noName: (): string => "Give the new version a name.",
  /** The work has a version of that name: a second click on Save, or a name taken. */
  nameTaken: (name: string): string => `The work already has a version named "${name}". Give the new version another name.`,
  emptyWords: (passageLabel: string): string => `${passageRecordName(passageLabel)} has empty words. Give its words for the new version.`,
  /** The rows the save would move are not the rows that were reviewed. */
  rowsChanged: (): string => "The rows changed since the review; look again.",
  clash: (variantNames: readonly string[], passageLabel: string): string =>
    `${variantNames.map(variantRecordName).join(" and ")} give ${passageRecordName(passageLabel)} different words. Choose its words for the new version in words.`,
  wordsForUnknownPassage: (passageLabel: string): string =>
    `${passageRecordName(passageLabel)} has no place in the old version and no promoted variant changes it, so it has no words to choose.`,
  choiceForFullRow: (line: string): string => `${rowName(line)} ticks every promoted variant and no other, so it moves with no choice.`,
  choiceForOtherRow: (line: string): string => `${rowName(line)} ticks none of the promoted variants, so it has no choice to make.`,
  renditionNotNeeded: (line: string, passageLabel: string): string => `${rowName(line)}: ${passageRecordName(passageLabel)} needs no rendition. He sang the new version's words there, or the old version has no words there.`,
  renditionTwice: (line: string, passageLabel: string): string => `${rowName(line)}: ${passageRecordName(passageLabel)} has two renditions. Give one.`,
  renditionMissing: (line: string, passageLabels: readonly string[]): string =>
    `${rowName(line)} moves only with a rendition for each passage where he sang the old version's words. Describe ${joined(passageLabels.map(passageRecordName))}.`,
};

/** The facts of the readout, by ID. */
export interface PromotionFacts {
  version: { id: number; name: string };
  newName: string;
  /** True when the new version becomes the standard version (HSA-376). */
  standard?: boolean;
  variantIds: readonly number[];
  full: ReadonlyArray<{ segmentId: number }>;
  partial: ReadonlyArray<{ segmentId: number; missing: readonly number[]; lost: ReadonlyArray<{ variantId: number }>; renditionPassages: readonly number[] }>;
  leftOut: readonly number[];
  unused: readonly number[];
  /** What each partial row does: "move" or "leave". */
  choiceOf: (segmentId: number) => "move" | "leave";
  rowLine: (segmentId: number) => string;
  /** A passage's label. */
  passage: (passageId: number) => string;
  /** A variant's name. */
  variant: (variantId: number) => string;
}

/** A row whose line cannot be read: it is named by what it is, never by its number (HSA-455). */
export const UNNAMED_ROW_WORDS = "a row of a show";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const rows = (n: number) => count(n, "row", "rows");
/** The names as given: `variant` and `passage` say each one in full. */
const quoted = (names: readonly string[]) => names.join(", ");

/** "n rows will move to it" and "n rows tick only some", as the lyric page's review says them (HSA-376). */
export const rowsMoveWords = (n: number): string => `${rows(n)} will move to it`;
export const rowsTickSomeWords = (n: number): string => `${rows(n)} tick only some`;

/**
 * What a promotion does to the standard version (HSA-376): the agent's plan and the lyric page's
 * review say it the same way. `current` is the name of the standard now; null leaves it unnamed.
 */
export function standardWords(standard: boolean, newName: string, current: string | null): string {
  if (standard) return `"${newName}" becomes the standard version. No other row moves.`;
  return current === null ? "The standard version does not change." : `"${current}" stays the standard version.`;
}

/** Counts on the lyric page's promote steps (HSA-376). */
export const promoteCountWords = {
  ticksRemoved: (n: number): string => `${count(n, "tick", "ticks")} removed`,
  recordingsCited: (n: number): string => count(n, "recording", "recordings"),
  places: (n: number): string => count(n, "place", "places"),
  linesChanged: (n: number): string => count(n, "line", "lines"),
  variants: (n: number): string => count(n, "variant", "variants"),
};

/** A suggested recording, as step 2 lists it: the row's line, the recording's type and its ID. */
export const suggestedRecordingWords = (rowLine: string, typeName: string, recordingId: number): string => `${rowLine} · ${typeName} #${recordingId}`;

/** The hint under "Make this the standard version" (HSA-376). */
export const STANDARD_LATER_WORDS = "Changing it later moves no row.";

/** Each step of the lyric page's promote flow, and its buttons (HSA-376; round 4 of the lyrics design review). */
export const PROMOTE_WORDS = {
  make: "Make a version from these…",
  next: "Next: review the rows",
  /** The promotion saves on its own (user, 2026-12-05), so it waits for the page's own unsaved changes. */
  unsaved: "This page has unsaved changes. Save or discard them first: a version made from variants saves on its own.",
  /** Opened from a show: the show's changes stay in its draft. */
  joined: "It saves on its own. The show's changes stay in its draft, unsaved, and the page goes back to the show.",
  undo: "Undo in History reverses all of it: the version, the moves and the ticks.",
  leftOut: (variantName: string) => `left out by the variant "${variantName}"`,
  changedBy: (variantNames: readonly string[]) => `changed by the variant ${variantNames.map((name) => `"${name}"`).join(" and ")}`,
  edited: "edited",
  staysOn: (versionName: string) => `stays on ${versionName}`,
  leaveIt: (versionName: string) => `Leave it on ${versionName}`,
  moveIt: "Move it",
  /** The bar over the ticked variants: "3 ticked · 4 rows tick all 3 · 2 rows tick only some". */
  bar: (ticked: number, full: number, partial: number) => `${ticked} ticked · ${rows(full)} tick all ${ticked} · ${rowsTickSomeWords(partial)}`,
  clearTicks: (ticked: number) => `Clear the ticks on ${ticked === 1 ? "the variant" : `all ${ticked} variants`}`,
  /** A clash: two variants give one passage different words. "Next" waits until one text is given. */
  clash: (passageLabel: string) => `The variants give ${passageLabel} different words. Give one text for the new version.`,
};

/** The review's "On save" lines (HSA-376). */
export function onSaveWords(f: { newName: string; places: number; citations: number; full: number; moved: number; staying: number; oldName: string; variants: number; unusedNames: readonly string[] }): string[] {
  const lines = [`+ The version "${f.newName}", with ${count(f.places, "place", "places")} and ${count(f.citations, "citation", "citations")}`];
  const total = f.full + f.moved;
  lines.push(`~ ${rows(total)} ${total === 1 ? "moves" : "move"} to it${f.moved > 0 ? `: the ${f.full} that tick all, and ${f.moved} by your choice` : ""}`);
  if (f.staying > 0) lines.push(`· ${rows(f.staying)} ${f.staying === 1 ? "stays" : "stay"} on ${f.oldName} with ${f.staying === 1 ? "its ticks" : "their ticks"}`);
  const unused = f.unusedNames.length === 0 ? "" : ` After the save, ${quoted(f.unusedNames.map((name) => `"${name}"`))} ${f.unusedNames.length === 1 ? "is" : "are"} used at no show.`;
  lines.push(`· The ${f.variants === 1 ? "variant stays" : `${f.variants} variants stay`} on ${f.oldName}.${unused}`);
  return lines;
}

/**
 * The plan in lines, for the agent (not an admin label): it names each row by its segment ID too,
 * because the agent sends its choices by that ID. The new version, the rows that move, each partial row with its choice, and what stays. */
export function promotionPlanWords(f: PromotionFacts): string[] {
  // The agent sends a passage by its ID (words, renditions), so the plan gives it after the name.
  const passage = (passageId: number) => `${passageRecordName(f.passage(passageId))} (passage ${passageId})`;
  const variant = (variantId: number) => variantRecordName(f.variant(variantId));
  const lines = [`PROMOTION: a new words version "${f.newName}", based on version ${f.version.id} ("${f.version.name}"), from the variants ${quoted(f.variantIds.map(variant))}. ${standardWords(f.standard === true, f.newName, null)}`];
  for (const passageId of f.leftOut) lines.push(`- ${passage(passageId)} gets no place: a variant leaves it out.`);
  lines.push(`${sentenceStart(rowsMoveWords(f.full.length))}: they tick every variant and no other, and lose those ticks.`);
  for (const row of f.full) lines.push(`- Segment ${row.segmentId} (${f.rowLine(row.segmentId)})`);
  if (f.partial.length > 0) {
    lines.push(`${sentenceStart(rowsTickSomeWords(f.partial.length))}. Each stays on "${f.version.name}" unless choices moves it.`);
    for (const row of f.partial) {
      const parts = [`- Segment ${row.segmentId} (${f.rowLine(row.segmentId)}): ${f.choiceOf(row.segmentId) === "move" ? "move it" : "leave it"}.`];
      if (row.missing.length > 0) parts.push(`It does not tick ${quoted(row.missing.map(variant))}.`);
      if (row.renditionPassages.length > 0) parts.push(`A move needs a rendition for ${row.renditionPassages.map(passage).join(", ")}.`);
      if (row.lost.length > 0) parts.push(`A move loses the tick on ${quoted(row.lost.map((tick) => variant(tick.variantId)))}.`);
      lines.push(parts.join(" "));
    }
  }
  if (f.unused.length > 0) lines.push(`The variants ${quoted(f.unused.map(variant))} stay on "${f.version.name}", used at no show.`);
  return lines;
}

const sentenceStart = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
