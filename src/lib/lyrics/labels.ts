// Relative imports: save rule 34 calls `passageLabelKey`, and the save rules run under plain Node for the import.
import { roleWords } from "../data/wording/passages.ts";

/**
 * The labels a work's passages should have (HSA-370; user, 2026-12-05, question 3): code proposes
 * them, and Review and save (or the MCP preview of `relabel_passages`) lists them before anything
 * is renamed. Rows point at the passage record, not its label, so a renamed passage keeps its rows.
 * Pure: no database, no React. The lyric page's draft and the relabel builder both call it.
 */

/**
 * The form in which two labels of one work's passages are compared: trimmed and ignoring case
 * (rule 34). The save rule, the label proposals and the legacy import's lyric file all call it.
 */
export const passageLabelKey = (label: string): string => label.trim().toLowerCase();

/** The roles that take a label from their order. A passage with no role, or "other", keeps its label. */
export type LabelledRole = "VERSE" | "CHORUS" | "REFRAIN" | "BRIDGE";
const LABELLED: ReadonlySet<string> = new Set<LabelledRole>(["VERSE", "CHORUS", "REFRAIN", "BRIDGE"]);

/** A passage as the proposal reads it: its key (an ID or a draft key), its label and its role. */
export interface LabelPassage<K> {
  key: K;
  label: string;
  role: string | null;
}

/** One label that changes. */
export interface Relabel<K> {
  key: K;
  from: string;
  to: string;
}

/**
 * The label of a new passage of a role, made on first use in a show row (HSA-372): the next verse
 * after the work's verses ("verse 3"), else the role alone ("chorus") while no passage holds it,
 * then with the first free number ("chorus 2"). `taken` is every label of the work, its new
 * passages too, compared trimmed and ignoring case, as rule 34 compares them.
 */
export function newPassageLabel(role: LabelledRole, taken: ReadonlyArray<{ label: string; role?: string | null }>): string {
  const words = roleWords(role);
  const used = new Set(taken.map((passage) => passageLabelKey(passage.label)));
  if (role !== "VERSE" && !used.has(words)) return words;
  let n = role === "VERSE" ? taken.filter((passage) => passage.role === "VERSE").length + 1 : 2;
  while (used.has(`${words} ${n}`)) n += 1;
  return `${words} ${n}`;
}

/**
 * The first proposed rename whose label another kept passage of the work holds in the end, or null. A
 * passage that is not placed in the standard version keeps its label, so a proposal can meet it:
 * the save refuses, and the curator deletes that passage or gives it another label. `kept` is
 * each kept passage with its label after the proposal.
 */
export function labelClash<K>(relabels: ReadonlyArray<Relabel<K>>, kept: ReadonlyArray<{ key: K; label: string }>): Relabel<K> | null {
  for (const relabel of relabels) {
    if (kept.some((passage) => passage.key !== relabel.key && passageLabelKey(passage.label) === passageLabelKey(relabel.to))) return relabel;
  }
  return null;
}

/**
 * The labels that change. Each passage placed in the standard version (the version shown by
 * default) is labelled by its role and the order in which it is first sung there: "verse 1" to
 * "verse n"; "chorus" when the version has one chorus, else "chorus 1" to "chorus n"; the same for
 * a refrain and a bridge. A verse always has its number. A passage with no role, with the role
 * "other", or not placed in the standard version keeps its label. `places` is the passage key of
 * each place of the standard version, in order; a repeat names its passage again.
 */
export function proposeLabels<K>(passages: ReadonlyArray<LabelPassage<K>>, places: readonly K[]): Array<Relabel<K>> {
  const firstSung: K[] = [];
  for (const key of places) if (!firstSung.includes(key)) firstSung.push(key);
  const byKey = new Map(passages.map((passage) => [passage.key, passage]));
  const ofRole = new Map<string, K[]>();
  for (const key of firstSung) {
    const role = byKey.get(key)?.role ?? null;
    if (role === null || !LABELLED.has(role)) continue;
    ofRole.set(role, [...(ofRole.get(role) ?? []), key]);
  }
  const out: Array<Relabel<K>> = [];
  for (const [role, keys] of ofRole) {
    keys.forEach((key, index) => {
      const words = roleWords(role as LabelledRole);
      const to = keys.length === 1 && role !== "VERSE" ? words : `${words} ${index + 1}`;
      const from = byKey.get(key)!.label;
      if (from.trim() !== to) out.push({ key, from, to });
    });
  }
  // In the order the passages are first sung, so the review reads top to bottom.
  return out.sort((a, b) => firstSung.indexOf(a.key) - firstSung.indexOf(b.key));
}
