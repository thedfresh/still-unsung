import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import type { PanelFields } from "@/lib/records/edit-types";
import { changedFields } from "@/lib/records/edit-values";
import { panelValues } from "@/lib/records/panel-edits";
import type { ChangeLine, DraftDoc } from "./draft";
import { diffLines } from "@/lib/changes/draft-change";
import { pageDiff } from "./draft-words";

/**
 * The page text and public mark of an entry of the show (HSA-358): a bill row, a lineup entry or a
 * singer entry, set in the record footer of the entry's ⋯ panel. A new entry has no panel, so it
 * saves with a new record's values. Pure: no database, no React.
 */

/** The entry's two fields; an entry that does not hold them (an old draft, a test) has a new record's. */
export const pageOf = (entry: Partial<PanelFields>): PanelFields => ({
  pageText: entry.pageText ?? NEW_RECORD_PANEL_FIELDS.pageText,
  publicMark: entry.publicMark ?? NEW_RECORD_PANEL_FIELDS.publicMark,
});

/** The columns of a stored entry's update that the footer changed, and their review lines. */
export function pageUpdate(old: Partial<PanelFields>, now: Partial<PanelFields>): { fields: Record<string, unknown>; lines: ChangeLine[] } {
  const [before, after] = [pageOf(old), pageOf(now)];
  return { fields: changedFields(panelValues(after), panelValues(before)), lines: diffLines(pageDiff(before, after)) };
}

/**
 * A draft kept before the entries held their page text and public mark. Each stored entry without
 * them takes the stored entry's values, so neither reads as changed.
 */
export function fillEntryPages(doc: DraftDoc, stored: DraftDoc): DraftDoc {
  const storedOf = new Map<string, Partial<PanelFields>>();
  mapEntries(stored, (entry) => {
    storedOf.set(entry.key, entry);
    return entry;
  });
  return mapEntries(doc, (entry) => {
    const from = storedOf.get(entry.key);
    if (!from || (entry.pageText !== undefined && entry.publicMark !== undefined)) return entry;
    return { ...entry, pageText: entry.pageText ?? from.pageText, publicMark: entry.publicMark ?? from.publicMark };
  });
}

/** Set the page text or public mark of the entry with this key, wherever it is in the draft. */
export const patchEntryPage = (doc: DraftDoc, key: string, patch: Partial<PanelFields>): DraftDoc => mapEntries(doc, (entry) => (entry.key === key ? { ...entry, ...patch } : entry));

type Entry = { key: string } & Partial<PanelFields>;

/** Every bill row, lineup entry, singer entry, passage covered and rendition of the draft through `change`. */
function mapEntries(doc: DraftDoc, change: <T extends Entry>(entry: T) => T): DraftDoc {
  const each = <T extends Entry>(entries: T[]) => entries.map((entry) => change(entry));
  return {
    ...doc,
    bill: each(doc.bill),
    lineup: each(doc.lineup),
    sets: doc.sets.map((set) => ({
      ...set,
      lineup: each(set.lineup),
      segments: set.segments.map((segment) => ({
        ...segment,
        lineup: segment.lineup && each(segment.lineup),
        vocals: segment.vocals && each(segment.vocals),
        // HSA-372: a passage covered and a rendition have a footer too.
        lyrics: segment.lyrics && { ...segment.lyrics, portion: each(segment.lyrics.portion), renditions: each(segment.lyrics.renditions) },
      })),
    })),
  };
}
