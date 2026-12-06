/**
 * How a promotion of variants into a new version reads (HSA-375): the plan that the MCP
 * `preview_action` `promote_variants` shows before the edits. Pure: no database, no React.
 */

/** The facts of the readout, by ID. */
export interface PromotionFacts {
  version: { id: number; name: string };
  newName: string;
  variantIds: readonly number[];
  full: ReadonlyArray<{ segmentId: number }>;
  partial: ReadonlyArray<{ segmentId: number; missing: readonly number[]; lost: ReadonlyArray<{ variantId: number }>; renditionPassages: readonly number[] }>;
  leftOut: readonly number[];
  unused: readonly number[];
  /** What each partial row does: "move" or "leave". */
  choiceOf: (segmentId: number) => "move" | "leave";
  rowLine: (segmentId: number) => string;
  passage: (passageId: number) => string;
  variant: (variantId: number) => string;
}

const rows = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`;
/** The names as given: `variant` and `passage` say each one in full. */
const quoted = (names: readonly string[]) => names.join(", ");

/** "n rows will move to it" and "n rows tick only some", as the lyric page's review says them (HSA-376). */
export const rowsMoveWords = (n: number): string => `${rows(n)} will move to it`;
export const rowsTickSomeWords = (n: number): string => `${rows(n)} tick only some`;

/** The plan in lines: the new version, the rows that move, each partial row with its choice, and what stays. */
export function promotionPlanWords(f: PromotionFacts): string[] {
  const lines = [`PROMOTION: a new words version "${f.newName}", based on version ${f.version.id} ("${f.version.name}"), from the variants ${quoted(f.variantIds.map(f.variant))}. The standard version does not change.`];
  for (const passageId of f.leftOut) lines.push(`- ${f.passage(passageId)} gets no place: a variant leaves it out.`);
  lines.push(`${sentenceStart(rowsMoveWords(f.full.length))}: they tick every variant and no other, and lose those ticks.`);
  for (const row of f.full) lines.push(`- Segment ${row.segmentId} (${f.rowLine(row.segmentId)})`);
  if (f.partial.length > 0) {
    lines.push(`${sentenceStart(rowsTickSomeWords(f.partial.length))}. Each stays on "${f.version.name}" unless choices moves it.`);
    for (const row of f.partial) {
      const parts = [`- Segment ${row.segmentId} (${f.rowLine(row.segmentId)}): ${f.choiceOf(row.segmentId) === "move" ? "move it" : "leave it"}.`];
      if (row.missing.length > 0) parts.push(`It does not tick ${quoted(row.missing.map(f.variant))}.`);
      if (row.renditionPassages.length > 0) parts.push(`A move needs a rendition for ${row.renditionPassages.map(f.passage).join(", ")}.`);
      if (row.lost.length > 0) parts.push(`A move loses the tick on ${quoted(row.lost.map((tick) => f.variant(tick.variantId)))}.`);
      lines.push(parts.join(" "));
    }
  }
  if (f.unused.length > 0) lines.push(`The variants ${quoted(f.unused.map(f.variant))} stay on "${f.version.name}", used at no show.`);
  return lines;
}

const sentenceStart = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
