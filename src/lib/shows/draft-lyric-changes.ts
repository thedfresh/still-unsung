import { diffLines, word, wordsLine, type Change, type ChangeLine, type Edit } from "@/lib/changes/draft-change";
import { coveredWords, NEW_PASSAGE_NEEDS_WORK,PASSAGE_CHANGE_OPTIONS, passageLabelClashWords, RENDITION_NEEDS_DESCRIPTION, roleWords, whichTimeWords } from "@/lib/data/wording/passages";
import { uniquePositions } from "@/lib/order/list-positions";
import { orNull, same } from "@/lib/records/edit-values";
import type { DraftDoc, DraftSegment } from "./draft";
import { pageUpdate } from "./draft-entry-page";
import { dropUnusedPassages, lyricsOf, NO_LYRICS, rowWork, type DraftRendition, type LyricPassage, type SegmentLyricsDraft } from "./draft-lyrics";
import { rowRemoval } from "./draft-panels";
import type { SegmentPlace } from "./draft-vocals";
import type { EditKnownFrom } from "./edit-types";

/**
 * The changes of the rows' lyric records (HSA-372), for the shared save: new passages first, then
 * the passages covered, the variants used and the renditions, and last the passages covered that
 * were removed, after the renditions that let go of them. A new record is a `create` with its key
 * as `ref`; a removed one is a delete with its parts (its notes and citations). Pure: no database,
 * no React.
 */

/** The passage as the save names it: its ID, or the `ref` of the new passage. */
const passageValue = (passage: LyricPassage): number | { ref: string } => (passage.ref.startsWith("p-") ? Number(passage.ref.slice(2)) : { ref: passage.ref });
const passageNeeds = (passage: LyricPassage | null): string[] => (passage !== null && !passage.ref.startsWith("p-") ? [passage.ref] : []);

const CHANGE_WORDS = new Map<string, string>(PASSAGE_CHANGE_OPTIONS);
const changeWords = (change: string | null) => (change === null ? null : (CHANGE_WORDS.get(change) ?? word(change)));
const knownFromWords = (from: EditKnownFrom | null) => (from ? `${from.label} (${from.kind})` : null);

/** "Which time", in words, for the review: "2nd time"; null when none is named. */
function timeWords(lyrics: SegmentLyricsDraft, entryKey: string | null): string | null {
  const entry = lyrics.portion.find((e) => e.key === entryKey);
  if (!entry) return null;
  const at = lyrics.portion.filter((e) => !e.removed && e.passage.ref === entry.passage.ref).findIndex((e) => e.key === entryKey);
  return at < 0 ? null : whichTimeWords(at + 1);
}

/** The review rows of a rendition, in the order of the band. */
const renditionRows = (r: DraftRendition, lyrics: SegmentLyricsDraft): Array<[string, string | null]> => [
  ["Description", orNull(r.description)],
  ["Passage", r.passage?.label ?? null],
  ["Which time", timeWords(lyrics, r.entryKey)],
  ["How", changeWords(r.change)],
  ["Words as sung", wordsLine(r.wording)],
  ["First known from", knownFromWords(r.firstKnownFrom)],
  ["Origin", r.origin?.label ?? null],
  ["How sure of the origin", r.origin ? word(r.originCertainty) : null],
];

/** The columns of a rendition, as the save takes them. `entryValue` names the entry of "which time". */
function renditionColumns(r: DraftRendition, entryValue: (key: string | null) => number | { ref: string } | null): Record<string, unknown> {
  return {
    description: orNull(r.description),
    passageId: r.passage ? passageValue(r.passage) : null,
    portionEntryId: entryValue(r.entryKey),
    change: r.change,
    wording: orNull(r.wording),
    firstKnownFromId: r.firstKnownFrom?.kind === "person" ? r.firstKnownFrom.id : null,
    firstKnownFromBandId: r.firstKnownFrom?.kind === "band" ? r.firstKnownFrom.id : null,
    originId: r.origin?.id ?? null,
    originCertainty: r.originCertainty,
  };
}

/** What every part of one row's changes reads. */
interface RowContext {
  segment: DraftSegment;
  lyrics: SegmentLyricsDraft;
  was: SegmentLyricsDraft;
  /** "segment 2". */
  where: string;
  /** The row the records hang from: its ID, or the `ref` of the new row. */
  parent: { segmentId: number | { ref: string } };
  /** The changes a new record of the row waits for (a new row). */
  needs: string[];
  base: DraftDoc;
  work: DraftDoc;
}

/** The label as rule 34 compares it: trimmed, ignoring case. */
const labelKey = (label: string) => label.trim().toLowerCase();

/**
 * True when another new passage of the same work in the draft, in this row or another live one,
 * has the same label under another key (rule 34): the save would refuse it.
 */
function clashes(work: DraftDoc, segment: DraftSegment, passage: { key: string; label: string }): boolean {
  const mine = rowWork(segment);
  return work.sets
    .filter((set) => !set.removed)
    .flatMap((set) => set.segments)
    .filter((row) => !row.removed && rowWork(row) === mine)
    .some((row) => dropUnusedPassages(lyricsOf(row)).newPassages.some((other) => other.key !== passage.key && labelKey(other.label) === labelKey(passage.label)));
}

/**
 * The new passages that a live entry or rendition names. A new work saves with its row, so its
 * passage waits for it. Two new passages of one work with one label are an error (rule 34).
 */
function passageChanges({ segment, lyrics, work: doc }: RowContext): Change[] {
  const newWork = !!segment.newWork;
  const workId = newWork ? { ref: `work-${segment.key}` } : segment.values.workId;
  return dropUnusedPassages(lyrics).newPassages.map((passage) => ({
    key: passage.key,
    kind: "new",
    title: `New passage of ${segment.workLabel ?? "the work"}: ${passage.label}`,
    lines: [{ field: "Passage", before: null, after: passage.label }, { field: "Role", before: null, after: roleWords(passage.role) }],
    edits: [{ op: "create", type: "Passage", ref: passage.key, fields: { workId, label: passage.label, role: passage.role } }],
    needs: newWork ? [segment.key] : [],
    ...(workId === null ? { error: NEW_PASSAGE_NEEDS_WORK } : clashes(doc, segment, passage) ? { error: passageLabelClashWords(passage.label.trim()) } : {}),
  }));
}

/** The new and moved passages covered. The stored ones keep their numbers while their order holds (`uniquePositions`). */
function entryChanges({ lyrics, was, where, parent, needs }: RowContext): Change[] {
  const live = lyrics.portion.filter((e) => !e.removed);
  const positions = uniquePositions(was.portion, live);
  const wasIndex = new Map(was.portion.filter((e) => !e.removed).map((e, i) => [e.key, i + 1]));
  const baseOf = new Map(was.portion.map((e) => [e.key, e]));
  return live.flatMap((entry, i): Change[] => {
    const title = `Passage covered ${i + 1} of ${where}: ${entry.passage.label}`;
    if (entry.id === null) {
      // Item 190: a new entry is heard unless marked, so only the mark is written.
      const marked = entry.notHeard === true;
      const edit: Edit = { op: "create", type: "PortionEntry", ref: entry.key, fields: { ...parent, position: positions.get(entry.key), passageId: passageValue(entry.passage), ...(marked ? { notHeard: true } : {}) } };
      const lines = [{ field: "Passage", before: null, after: entry.passage.label }, { field: "Place in the order", before: null, after: String(i + 1) }, ...(marked ? [{ field: "Words sung", before: null, after: coveredWords(true) }] : [])];
      return [{ key: entry.key, kind: "new", title, lines, edits: [edit], needs: [...needs, ...passageNeeds(entry.passage)] }];
    }
    const old = baseOf.get(entry.key);
    if (!old) return [];
    const page = pageUpdate(old, entry);
    const fields: Record<string, unknown> = { ...page.fields };
    if (positions.get(entry.key) !== old.position) fields.position = positions.get(entry.key);
    const [wasMarked, marked] = [old.notHeard === true, entry.notHeard === true];
    if (marked !== wasMarked) fields.notHeard = marked;
    if (Object.keys(fields).length === 0) return [];
    const order: [string, string | null, string | null] = ["Place in the order", String(wasIndex.get(entry.key) ?? ""), String(i + 1)];
    const lines = [...diffLines([order, ["Words sung", coveredWords(wasMarked), coveredWords(marked)]]), ...page.lines];
    return [{ key: entry.key, kind: "changed", title, lines, edits: [{ op: "update", type: "PortionEntry", id: entry.id, rev: old.rev, fields }], needs: [] }];
  });
}

/** The variants ticked and unticked. */
function tickChanges({ lyrics, was, where, parent, needs, base, work }: RowContext): Change[] {
  const baseOf = new Map(was.ticks.map((t) => [t.key, t]));
  return lyrics.ticks.flatMap((tick): Change[] => {
    const title = `Variant used on ${where}: ${tick.variant.label}`;
    if (tick.id === null && !tick.removed) {
      // HSA-373: a variant declared on the lyric page in this draft saves first, in the same changeset.
      const variantId = tick.variantRef ? { ref: tick.variantRef } : tick.variant.id;
      const waits = tick.variantRef ? [...needs, tick.variantRef] : needs;
      return [{ key: tick.key, kind: "new", title, lines: [{ field: "Variant", before: null, after: tick.variant.label }], edits: [{ op: "create", type: "SegmentVariant", ref: tick.key, fields: { ...parent, variantId } }], needs: waits }];
    }
    const old = baseOf.get(tick.key);
    if (tick.id === null || !tick.removed || !old) return [];
    return [rowRemoval(base, tick.key, title, { field: "Variant", before: tick.variant.label, after: null }, { type: "SegmentVariant", id: tick.id, rev: old.rev }, work)];
  });
}

/** The renditions: new, changed and removed. A rendition waits for a new passage or a new entry it names. */
function renditionChanges({ lyrics, was, where, parent, needs, base, work }: RowContext): Change[] {
  const baseOf = new Map(was.renditions.map((r) => [r.key, r]));
  const entryValue = (key: string | null) => {
    const entry = lyrics.portion.find((e) => e.key === key && !e.removed);
    return entry ? (entry.id ?? { ref: entry.key }) : null;
  };
  const wasValue = (key: string | null) => (key === null ? null : (was.portion.find((e) => e.key === key)?.id ?? null));
  return lyrics.renditions.flatMap((r): Change[] => {
    const title = `Rendition on ${where}: ${orNull(r.description) ?? "no description yet"}`;
    const error = orNull(r.description) === null ? { error: RENDITION_NEEDS_DESCRIPTION } : {};
    const entry = lyrics.portion.find((e) => e.key === r.entryKey);
    const waits = [...passageNeeds(r.passage), ...(entry && entry.id === null ? [entry.key] : [])];
    if (r.id === null) {
      if (r.removed) return [];
      const fields = Object.fromEntries(Object.entries(renditionColumns(r, entryValue)).filter(([field, value]) => value !== null && !(field === "originCertainty" && value === "CONFIRMED")));
      const lines = diffLines(renditionRows(r, lyrics).map(([field, after]) => [field, null, after]));
      return [{ key: r.key, kind: "new", title, lines, edits: [{ op: "create", type: "Rendition", ref: r.key, fields: { ...parent, ...fields } }], needs: [...needs, ...waits], ...error }];
    }
    const old = baseOf.get(r.key);
    if (!old) return [];
    if (r.removed) return [rowRemoval(base, r.key, title, { field: "Description", before: orNull(old.description), after: null }, { type: "Rendition", id: r.id, rev: old.rev }, work)];
    const [before, after] = [renditionColumns(old, wasValue), renditionColumns(r, entryValue)];
    const page = pageUpdate(old, r);
    const fields = { ...Object.fromEntries(Object.entries(after).filter(([field, value]) => !same(value, before[field]))), ...page.fields };
    if (Object.keys(fields).length === 0) return [];
    const wasRows = renditionRows(old, was);
    const lines = [...diffLines(renditionRows(r, lyrics).map(([field, value], i) => [field, wasRows[i][1], value])), ...page.lines];
    return [{ key: r.key, kind: "changed", title, lines, edits: [{ op: "update", type: "Rendition", id: r.id, rev: old.rev, fields }], needs: waits, ...error }];
  });
}

/**
 * The removed passages covered, last. A rendition that named one as "which time" lets go of it
 * first, in the same save: the removal needs that change, and its review lists the rendition.
 */
function entryRemovals({ lyrics, was, where, base, work }: RowContext, renditions: Change[]): Change[] {
  const baseOf = new Map(was.portion.map((e) => [e.key, e]));
  return lyrics.portion.flatMap((entry): Change[] => {
    const old = baseOf.get(entry.key);
    if (!entry.removed || entry.id === null || !old) return [];
    const letGo = was.renditions.filter((r) => r.entryKey === entry.key && renditions.some((c) => c.key === r.key));
    const removal = rowRemoval(base, entry.key, `Passage covered of ${where}: ${entry.passage.label}`, { field: "Passage covered", before: entry.passage.label, after: null }, { type: "PortionEntry", id: entry.id, rev: old.rev }, work);
    const named: ChangeLine[] = letGo.map((r) => ({ field: "Which time of a rendition", before: `"${orNull(r.description) ?? "no description"}"`, after: null }));
    return [{ ...removal, lines: [...removal.lines, ...named], needs: letGo.map((r) => r.key) }];
  });
}

/**
 * The changes of every row's lyric records. A row that was deleted, or that has no change of its
 * own yet (a blank row), has none: a delete of the row takes its records (`withParts`).
 */
export function lyricChanges(base: DraftDoc, work: DraftDoc, placeOf: SegmentPlace): Change[] {
  const baseOf = new Map(base.sets.flatMap((set) => set.segments.map((s) => [s.key, s] as const)));
  const seen = new Set<string>();
  // Two rows of one work may list the same new passage: the save makes it once.
  const once = (change: Change) => change.kind !== "new" || change.key.slice(0, 3) !== "psg" || (!seen.has(change.key) && !!seen.add(change.key));
  return work.sets
    .filter((set) => !set.removed)
    .flatMap((set) => set.segments)
    .flatMap((segment) => {
      const found = placeOf(segment);
      if (!found) return [];
      const old = baseOf.get(segment.key);
      const ctx: RowContext = {
        segment,
        lyrics: lyricsOf(segment),
        was: old ? lyricsOf(old) : NO_LYRICS,
        where: found.words,
        parent: { segmentId: segment.id === null ? { ref: segment.key } : segment.id },
        needs: found.needs,
        base,
        work,
      };
      const renditions = renditionChanges(ctx);
      return [...passageChanges(ctx).filter(once), ...entryChanges(ctx), ...tickChanges(ctx), ...renditions, ...entryRemovals(ctx, renditions)];
    });
}
