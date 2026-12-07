/**
 * The footnotes of the Sources view: the collector that numbers them in reading order and builds the
 * source list. Pure: no database, no React. Split from `sources.ts` (HSA-384) to keep files under 300 lines.
 */
import type { PublicCitation } from "@/lib/data/public/show-types";
import { sourceKeys, type SourceLine } from "@/lib/data/wording";

/** One footnote: the claim, then one line per reason (a certainty, a citation, a transcriber). */
export interface SourceNote {
  number: number;
  claim: string;
  lines: SourceLine[];
}

/** One entry of the full source list: a source, a recording or a contributor, with its footnotes. */
export interface SourceListEntry {
  key: string;
  label: string;
  notes: number[];
}

/** Collects the footnotes in reading order, with the source list and what each recording supports. */
export class Notes {
  readonly list: SourceNote[] = [];
  readonly sources = new Map<string, SourceListEntry>();
  readonly supports = new Map<number, { claim: string; note: number }[]>();

  /** Add a footnote when it has lines. Returns its number, or null for none. */
  add(claim: string, lines: (SourceLine | null)[], citations: PublicCitation[]): number | null {
    const kept = lines.filter((line): line is SourceLine => Boolean(line));
    if (kept.length === 0) return null;
    const number = this.list.length + 1;
    this.list.push({ number, claim, lines: kept });
    for (const c of citations) {
      for (const { key, label } of sourceKeys(c)) {
        const entry = this.sources.get(key) ?? { key, label, notes: [] };
        if (!entry.notes.includes(number)) entry.notes.push(number);
        this.sources.set(key, entry);
      }
      if (c.recording) {
        const list = this.supports.get(c.recording.id) ?? [];
        if (!list.some((s) => s.note === number)) list.push({ claim, note: number });
        this.supports.set(c.recording.id, list);
      }
    }
    return number;
  }
}

export const notesOf = (n: number | null): number[] => (n === null ? [] : [n]);

export function byEntity(citations: PublicCitation[]): Map<number, PublicCitation[]> {
  const out = new Map<number, PublicCitation[]>();
  for (const c of citations) out.set(c.entityId, [...(out.get(c.entityId) ?? []), c]);
  return out;
}
