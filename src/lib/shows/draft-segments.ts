import { rowInSetWords } from "@/lib/data/wording/record-frame";
import { planMove, type SegmentRow } from "@/lib/compound/moves";
import { numberSegments, type Change, type DraftDoc, type DraftSegment, type DraftSet } from "./draft";
import { diffLines } from "@/lib/changes/draft-change";
import { pageDiff } from "./draft-words";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import { panelValues } from "@/lib/records/panel-edits";
import type { PanelFields } from "@/lib/records/edit-types";
import { newSegmentFields, newSegmentLines, segmentRows } from "./draft-segment-lines";
import { segmentValues, SUMMARY_LIMIT, textOrNull, type Edit } from "./edit-edits";
import type { EditChoice } from "./edit-types";
import { describeAttached, summarizeSet } from "./draft-moves";
import { positionsOf } from "./draft-positions";
import { rowState, type RowState } from "./setlist-row";
import { isNewRecord, newBandChangeKey, recordValue } from "@/lib/records/new-records";

/** A set whose band the save makes needs that band's change (HSA-513), as a bill act does. */
const bandNeeds = (set: DraftSet): string[] => (set.band && isNewRecord(set.band.id) ? [newBandChangeKey(set.band.id)] : []);

/**
 * The sort keys of the live rows of one set, in order. A stored segment keeps its key while the
 * order allows it. A segment the user moved gives way first, so the row that moved is the row
 * that changes. A moved segment that came back to a place where its old key fits keeps it.
 */
export function assignKeys(group: DraftSegment[], baseOf: Map<string, DraftSegment>): Map<string, string> {
  const oldKey = (s: DraftSegment) => baseOf.get(s.key)?.sortKey ?? null;
  // The segments that keep their key: first the ones nobody moved, then the moved ones that still fit.
  const kept = new Map<number, string>();
  let prev: string | null = null;
  group.forEach((s, i) => {
    const key = oldKey(s);
    if (key !== null && !s.moved && (prev === null || key > prev)) {
      kept.set(i, key);
      prev = key;
    }
  });
  const fixed = new Map(kept);
  prev = null;
  group.forEach((s, i) => {
    const key = fixed.get(i) ?? oldKey(s);
    if (fixed.has(i)) prev = key;
    else if (key !== null && (prev === null || key > prev)) {
      const next = [...fixed.entries()].find(([at]) => at > i)?.[1] ?? null;
      if (next === null || key < next) {
        kept.set(i, key);
        prev = key;
      }
    }
  });
  // Each run of rows without a kept key gets keys between its kept neighbours: the shared move plan.
  const keys = new Map<string, string>();
  const keptRows = group.flatMap((s, at): SegmentRow[] => (kept.has(at) ? [{ id: at, setId: 0, sortKey: kept.get(at)! }] : []));
  group.forEach((s, at) => {
    if (kept.has(at)) keys.set(s.key, kept.get(at)!);
  });
  let i = 0;
  while (i < group.length) {
    if (kept.has(i)) {
      i += 1;
      continue;
    }
    let j = i + 1;
    while (j < group.length && !kept.has(j)) j += 1;
    const run = group.slice(i, j).map((_, k): SegmentRow => ({ id: i + k, setId: 0, sortKey: "" }));
    const plan = planMove(new Map([[0, [...keptRows, ...run]]]), run.map((r) => r.id), j < group.length ? { setId: 0, at: "before", target: j } : { setId: 0, at: "end" });
    for (const [id, placed] of plan.placed) keys.set(group[id].key, placed.sortKey);
    i = j;
  }
  return keys;
}

/** The page text and public mark of a set that differ from `before`, as the shared save names them. */
function changedPanelValues(before: PanelFields, after: PanelFields): Record<string, unknown> {
  const [was, now] = [panelValues(before), panelValues(after)];
  return Object.fromEntries(Object.entries(now).filter(([name, value]) => value !== was[name as keyof typeof was]));
}

/** The work of a segment for the review lines: a work to make says so. */
const workShown = (segment: DraftSegment) => (segment.newWork && segment.workLabel ? `${segment.workLabel} (new work)` : segment.workLabel);

/** What stops a row from saving: a title with no choice, or a new work with no work kind. */
function rowError(segment: DraftSegment, state: RowState, workKindId: number | null): string | null {
  if (state === "unresolved") {
    const typed = textOrNull(segment.typed ?? "");
    return typed === null ? "Type a title, or choose Talk or Unknown song." : `"${typed}" is not in the catalogue. Choose New work, Talk or Unknown song.`;
  }
  if (state === "newWork" && workKindId === null) return "A new work needs a work kind. Add one in the lists first.";
  return null;
}

/** A row's name for the title of a change: the song and its set, or the row and its set (HSA-455). */
function rowTitle(number: string, workLabel: string | null | undefined, setNumber: number): string {
  const words = rowInSetWords(number, workLabel || null, setNumber);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A stored row as the draft began: its set, the row and the numbers of its set. */
interface Owner {
  set: DraftSet;
  segment: DraftSegment;
  numbers: ReturnType<typeof numberSegments>;
}

/** What the changes of the segments read from the base and the working copy. */
interface Context {
  owner: Map<string, Owner>;
  /** "Set n" numbers of the working copy and of the base, by set key. */
  setNumber: Map<string, number>;
  baseSetNumber: Map<string, number>;
}

/**
 * A deleted stored row. The edit asks the save to delete the segment with everything that hangs
 * from it (`withParts`): the server walks the parts when it checks the save, so the draft holds no
 * list of them, and the editor, the admin and the MCP tools delete a segment the same way.
 */
function removedChange(ctx: Context, found: Owner): Change {
  const old = found.segment;
  const number = found.numbers.get(old.key)?.number ?? "";
  const title = rowTitle(number, old.workLabel, ctx.baseSetNumber.get(found.set.key) ?? 1);
  const also = describeAttached(old.attached ?? []);
  const lines = [{ field: "Row", before: title, after: null }, ...(also.length > 0 ? [{ field: "Also deleted", before: also.join(", "), after: null }] : [])];
  return { key: old.key, kind: "removed", title, lines, edits: [{ op: "delete", type: "Segment", id: old.id!, rev: old.rev, withParts: true }], needs: [] };
}

/** The changes of one set's segments. A stored segment that moved gets a new sort key. */
function segmentChanges(ctx: Context, oldSet: DraftSet | null, set: DraftSet, setRef: number | { ref: string }, setNeeds: string[], workKindId: number | null): Change[] {
  // The sort keys of a group come from the same set only: a row that crossed a setbreak gets a new key.
  const baseOf = new Map((oldSet?.segments ?? []).map((s) => [s.key, s]));
  const numbers = numberSegments(set.segments);
  let sortKeys = new Map<string, string>();
  let orderError: string | undefined;
  try {
    sortKeys = assignKeys(set.segments.filter((s) => !s.removed), baseOf);
  } catch {
    orderError = "The segments of this set have equal or unordered sort keys. Ask for help.";
  }
  const out: Change[] = [];
  for (const segment of set.segments) {
    const found = ctx.owner.get(segment.key);
    const old = found?.segment;
    if (segment.removed) {
      if (found) out.push(removedChange(ctx, found));
      continue;
    }
    const state = rowState(segment);
    if (state === "blank") continue;
    const number = numbers.get(segment.key)?.number ?? "";
    const shownTitle = state === "unresolved" ? textOrNull(segment.typed ?? "") : segment.workLabel;
    const title = rowTitle(number, shownTitle, ctx.setNumber.get(set.key) ?? 1);
    const tooLong = segment.values.summary.trim().length > SUMMARY_LIMIT;
    const error = rowError(segment, state, workKindId) ?? (tooLong ? `The summary may have at most ${SUMMARY_LIMIT} characters.` : orderError);
    const workEdits: Edit[] = state === "newWork" && workKindId !== null ? [{ op: "create", type: "Work", ref: `work-${segment.key}`, fields: { title: segment.workLabel, workKindId } }] : [];
    const needs = setNeeds;
    const sortKey = sortKeys.get(segment.key) ?? "";
    const newWork = !!segment.newWork;
    if (!old) {
      const values = newSegmentFields(segment.values, newWork);
      const lines = newSegmentLines(segment.values, workShown(segment), newWork);
      const workRef = workEdits.length > 0 ? { workId: { ref: `work-${segment.key}` } } : {};
      out.push({
        key: segment.key,
        kind: "new",
        title,
        lines: [{ field: "Place in the set", before: null, after: number }, ...lines],
        edits: [...workEdits, { op: "create", type: "Segment", ref: segment.key, fields: { setId: setRef, sortKey, ...values, ...workRef } }],
        needs,
        ...(error ? { error } : {}),
      });
      continue;
    }
    const wanted = segmentValues(segment.values, newWork);
    const before = segmentValues(old.values, !!old.newWork);
    const fields = Object.fromEntries(Object.entries(wanted).filter(([name, value]) => value !== before[name]));
    const changedSet = found!.set.key !== set.key;
    const moved = sortKey !== old.sortKey || changedSet;
    if (sortKey !== old.sortKey) fields.sortKey = sortKey;
    if (changedSet) fields.setId = setRef;
    if (workEdits.length > 0) fields.workId = { ref: `work-${segment.key}` };
    if (Object.keys(fields).length === 0) continue;
    const was = segmentRows(old.values, workShown(old), !!old.newWork);
    const now = segmentRows(segment.values, workShown(segment), newWork);
    const oldNumber = found!.numbers.get(old.key)?.number ?? null;
    const lines = diffLines([
      ...was.map(([field, value], i): [string, string | null, string | null] => [field, value, now[i][1]]),
      ["Set", changedSet ? `Set ${ctx.baseSetNumber.get(found!.set.key)}` : null, changedSet ? `Set ${ctx.setNumber.get(set.key)}` : null],
      ["Place in the set", oldNumber, moved ? number : oldNumber],
    ]);
    out.push({ key: segment.key, kind: "changed", title, lines, edits: [...workEdits, { op: "update", type: "Segment", id: segment.id!, rev: old.rev, fields }], needs, ...(error ? { error } : {}) });
  }
  return out;
}

/** The changes of the sets: new sets, a new type, band, reason or order, deleted sets, and every segment change. */
export function setChanges(base: DraftDoc, work: DraftDoc, setTypes: EditChoice[], workKindId: number | null, reasons: EditChoice[] = []): Change[] {
  const baseSets = new Map(base.sets.map((s) => [s.key, s]));
  const shown = work.sets.filter((s) => !s.removed);
  const positions = positionsOf(shown);
  const typeName = (id: number) => setTypes.find((t) => t.id === id)?.label ?? null;
  const reasonName = (id: number | null) => (id === null ? null : (reasons.find((r) => r.id === id)?.label ?? null));
  const ctx: Context = {
    owner: new Map(base.sets.flatMap((set) => {
      const numbers = numberSegments(set.segments);
      return set.segments.map((segment): [string, Owner] => [segment.key, { set, segment, numbers }]);
    })),
    setNumber: new Map(shown.map((s, i) => [s.key, i + 1])),
    baseSetNumber: new Map(base.sets.map((s, i) => [s.key, i + 1])),
  };
  const sets: Change[] = [];
  const segments: Change[] = [];
  const deleted: Change[] = [];
  work.sets.forEach((set) => {
    const old = baseSets.get(set.key);
    const at = shown.indexOf(set);
    const title = `Set ${at + 1}`;
    if (set.removed) {
      // The rows go first, then the set, in the same save. The set needs every row it held.
      const rowChanges = segmentChanges(ctx, old ?? null, set, set.id ?? { ref: set.key }, [], workKindId);
      segments.push(...rowChanges);
      if (!old || set.id === null) return;
      const baseTitle = `Set ${base.sets.findIndex((s) => s.key === set.key) + 1}`;
      const gone = summarizeSet(base, set.key);
      const also = [`${gone.rows} ${gone.rows === 1 ? "row" : "rows"}`, ...gone.attached];
      const lines = [{ field: "Set", before: `${baseTitle}: ${typeName(old.setTypeId) ?? ""}`, after: null }, ...(gone.rows > 0 ? [{ field: "Also deleted", before: also.join(", "), after: null }] : [])];
      deleted.push({ key: set.key, kind: "removed", title: baseTitle, lines, edits: [{ op: "delete", type: "Set", id: set.id, rev: old.rev, withParts: true }], needs: old.segments.map((s) => s.key) });
      return;
    }
    if (set.id === null) {
      const fields: Record<string, unknown> = { showId: work.showId, position: positions.get(set.key), setTypeId: set.setTypeId };
      if (set.band) fields.bandId = recordValue("band", set.band.id);
      if (set.incompleteReasonId !== null) fields.incompleteReasonId = set.incompleteReasonId;
      // The page text and the public mark go only when they differ from a new record's.
      Object.assign(fields, changedPanelValues(NEW_RECORD_PANEL_FIELDS, set));
      sets.push({
        key: set.key,
        kind: "new",
        title,
        lines: [
          { field: "Set type", before: null, after: typeName(set.setTypeId) },
          ...(set.band ? [{ field: "Band", before: null, after: set.band.label }] : []),
          ...(set.incompleteReasonId === null ? [] : [{ field: "Why incomplete", before: null, after: reasonName(set.incompleteReasonId) }]),
          ...diffLines(pageDiff(NEW_RECORD_PANEL_FIELDS, set)).map((line) => ({ ...line, before: null })),
        ],
        edits: [{ op: "create", type: "Set", ref: set.key, fields }],
        needs: bandNeeds(set),
      });
    } else if (old) {
      const fields: Record<string, unknown> = {};
      if (set.setTypeId !== old.setTypeId) fields.setTypeId = set.setTypeId;
      if ((set.band?.id ?? null) !== (old.band?.id ?? null)) fields.bandId = recordValue("band", set.band?.id ?? null);
      // A draft kept by an older page has no band or reason: read it as none.
      if ((set.incompleteReasonId ?? null) !== (old.incompleteReasonId ?? null)) fields.incompleteReasonId = set.incompleteReasonId ?? null;
      Object.assign(fields, changedPanelValues(old, set));
      const position = positions.get(set.key)!;
      if (position !== old.position) fields.position = position;
      if (Object.keys(fields).length > 0) {
        const lines = diffLines([
          ["Set type", typeName(old.setTypeId), typeName(set.setTypeId)],
          ["Band", old.band?.label ?? null, set.band?.label ?? null],
          ["Why incomplete", reasonName(old.incompleteReasonId), reasonName(set.incompleteReasonId)],
          ...pageDiff(old, set),
          ["Place in the show", `Set ${base.sets.findIndex((s) => s.key === set.key) + 1}`, title],
        ]);
        sets.push({ key: set.key, kind: "changed", title, lines, edits: [{ op: "update", type: "Set", id: set.id, rev: old.rev, fields }], needs: bandNeeds(set) });
      }
    }
    segments.push(...segmentChanges(ctx, old ?? null, set, set.id === null ? { ref: set.key } : set.id, set.id === null ? [set.key] : [], workKindId));
  });
  // A deleted set needs only the rows that have a change of their own (a row that did not change cannot be in it).
  const known = new Set(segments.map((c) => c.key));
  return [...sets, ...segments, ...deleted.map((c) => ({ ...c, needs: c.needs.filter((key) => known.has(key)) }))];
}
