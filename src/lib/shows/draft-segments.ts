import { keyBetween } from "@/lib/sort-key";
import { numberSegments, type Change, type DraftDoc, type DraftSegment, type DraftSet } from "./draft";
import { diffLines, word, yesNo } from "./draft-words";
import { segmentValues, SUMMARY_LIMIT, textOrNull, type Edit, type SegmentDraft } from "./edit-edits";
import type { EditChoice } from "./edit-types";
import { describeAttached, summarizeSet } from "./draft-moves";
import { positionsOf } from "./draft-positions";
import { rowState, type RowState } from "./setlist-row";

/**
 * The sort keys of one group of siblings, in order. A stored segment keeps its key while the
 * order allows it. A segment the user moved gives way first, so the row that moved is the row
 * that changes. A moved segment that came back to a place where its old key fits keeps it.
 */
export function assignKeys(group: DraftSegment[], baseOf: Map<string, DraftSegment>): Map<string, string> {
  const oldKey = (s: DraftSegment) => {
    const old = baseOf.get(s.key);
    return old !== undefined && old.parentKey === s.parentKey ? old.sortKey : null;
  };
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
  const keys = new Map<string, string>();
  let before: string | null = null;
  let i = 0;
  while (i < group.length) {
    const key = kept.get(i);
    if (key !== undefined) {
      keys.set(group[i].key, key);
      before = key;
      i += 1;
      continue;
    }
    let j = i + 1;
    while (j < group.length && !kept.has(j)) j += 1;
    const upper = j < group.length ? kept.get(j)! : null;
    for (let k = i; k < j; k += 1) {
      before = keyBetween(before, upper);
      keys.set(group[k].key, before);
    }
    i = j;
  }
  return keys;
}

const segmentRows = (values: SegmentDraft, label: string | null): Array<[string, string | null]> => {
  const talk = values.delivery === "SPOKEN";
  return [
    ["Work", label],
    ["Delivery", word(values.delivery)],
    ["Extent", talk ? null : word(values.extent)],
    ["Portion note", talk ? null : textOrNull(values.portionNote)],
    ["Runs into the next segment", yesNo(values.joinsNext)],
    ["Summary", textOrNull(values.summary)],
  ];
};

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

/** A deleted stored row: the records that hang from it go first, then the row, all in one save. */
function removedChange(found: Owner, set: DraftSet): Change {
  const old = found.segment;
  const number = found.numbers.get(old.key)?.number ?? "";
  const title = `Segment ${number}${old.workLabel ? ` ${old.workLabel}` : ""}`;
  const attached = old.attached ?? [];
  // The list holds each record before the records that hang from it, so the children go first.
  const order = (type: string) => (type === "NoteAttachment" ? 0 : type === "Note" ? 2 : 1);
  const edits: Edit[] = attached
    .map((a, index) => ({ a, index }))
    .sort((x, y) => order(x.a.type) - order(y.a.type) || y.index - x.index)
    .map(({ a }) => a)
    .map((a) => ({ op: "delete", type: a.type, id: a.id, ...(a.rev === undefined ? {} : { rev: a.rev }) }));
  edits.push({ op: "delete", type: "Segment", id: old.id!, rev: old.rev });
  const inside = new Set([old.key]);
  const needs = set.segments.filter((s) => s.removed && s.parentKey !== null && inside.has(s.parentKey) && inside.add(s.key)).map((s) => s.key);
  const also = describeAttached(attached);
  const lines = [{ field: "Segment", before: title, after: null }, ...(also.length > 0 ? [{ field: "Also deleted", before: also.join(", "), after: null }] : [])];
  return { key: old.key, kind: "removed", title, lines, edits, needs };
}

/** The changes of one set's segments. A stored segment that moved gets a new sort key and parent. */
function segmentChanges(ctx: Context, oldSet: DraftSet | null, set: DraftSet, setRef: number | { ref: string }, setNeeds: string[], workKindId: number | null): Change[] {
  // The sort keys of a group come from the same set only: a row that crossed a setbreak gets a new key.
  const baseOf = new Map((oldSet?.segments ?? []).map((s) => [s.key, s]));
  const numbers = numberSegments(set.segments);
  const newKeys = new Set(set.segments.filter((s) => s.id === null).map((s) => s.key));
  const groups = new Map<string | null, DraftSegment[]>();
  for (const segment of set.segments.filter((s) => !s.removed)) groups.set(segment.parentKey, [...(groups.get(segment.parentKey) ?? []), segment]);
  const sortKeys = new Map<string, string>();
  let orderError: string | undefined;
  for (const group of groups.values()) {
    try {
      for (const [key, value] of assignKeys(group, baseOf)) sortKeys.set(key, value);
    } catch {
      orderError = "The segments of this set have equal or unordered sort keys. Ask for help.";
    }
  }
  const out: Change[] = [];
  for (const segment of set.segments) {
    const found = ctx.owner.get(segment.key);
    const old = found?.segment;
    if (segment.removed) {
      if (found) out.push(removedChange(found, set));
      continue;
    }
    const state = rowState(segment);
    if (state === "blank") continue;
    const number = numbers.get(segment.key)?.number ?? "";
    const shownTitle = state === "unresolved" ? textOrNull(segment.typed ?? "") : segment.workLabel;
    const title = `Segment ${number}${shownTitle ? ` ${shownTitle}` : ""}`;
    const tooLong = segment.values.summary.trim().length > SUMMARY_LIMIT;
    const error = rowError(segment, state, workKindId) ?? (tooLong ? `The summary may have at most ${SUMMARY_LIMIT} characters.` : orderError);
    const workEdits: Edit[] = state === "newWork" && workKindId !== null ? [{ op: "create", type: "Work", ref: `work-${segment.key}`, fields: { title: segment.workLabel, workKindId } }] : [];
    const parentNew = segment.parentKey !== null && newKeys.has(segment.parentKey);
    const parentRef = segment.parentKey === null ? null : parentNew ? { ref: segment.parentKey } : Number(segment.parentKey.slice(4));
    const needs = [...setNeeds, ...(parentNew ? [segment.parentKey!] : [])];
    const sortKey = sortKeys.get(segment.key) ?? "";
    if (!old) {
      const values = Object.fromEntries(Object.entries(segmentValues(segment.values)).filter(([, v]) => v !== null && v !== "STOPS" && v !== "COMPLETE"));
      const lines = segmentRows(segment.values, workShown(segment))
        .filter(([field, value]) => value !== null && (field !== "Runs into the next segment" || segment.values.joinsNext))
        .map(([field, after]) => ({ field, before: null, after }));
      const workRef = workEdits.length > 0 ? { workId: { ref: `work-${segment.key}` } } : {};
      out.push({
        key: segment.key,
        kind: "new",
        title,
        lines: [{ field: "Place in the set", before: null, after: number }, ...lines],
        edits: [...workEdits, { op: "create", type: "Segment", ref: segment.key, fields: { setId: setRef, sortKey, ...(parentRef === null ? {} : { parentId: parentRef }), ...values, ...workRef } }],
        needs,
        ...(error ? { error } : {}),
      });
      continue;
    }
    const wanted = segmentValues(segment.values);
    const before = segmentValues(old.values);
    const fields = Object.fromEntries(Object.entries(wanted).filter(([name, value]) => value !== before[name]));
    const changedSet = found!.set.key !== set.key;
    const moved = segment.parentKey !== old.parentKey || sortKey !== old.sortKey || changedSet;
    if (sortKey !== old.sortKey) fields.sortKey = sortKey;
    if (segment.parentKey !== old.parentKey) fields.parentId = parentRef;
    if (changedSet) fields.setId = setRef;
    if (workEdits.length > 0) fields.workId = { ref: `work-${segment.key}` };
    if (Object.keys(fields).length === 0) continue;
    const was = segmentRows(old.values, workShown(old));
    const now = segmentRows(segment.values, workShown(segment));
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
      deleted.push({ key: set.key, kind: "removed", title: baseTitle, lines, edits: [{ op: "delete", type: "Set", id: set.id, rev: old.rev }], needs: old.segments.map((s) => s.key) });
      return;
    }
    if (set.id === null) {
      const fields: Record<string, unknown> = { showId: work.showId, position: positions.get(set.key), setTypeId: set.setTypeId };
      if (set.band) fields.bandId = set.band.id;
      if (set.incompleteReasonId !== null) fields.incompleteReasonId = set.incompleteReasonId;
      sets.push({
        key: set.key,
        kind: "new",
        title,
        lines: [
          { field: "Set type", before: null, after: typeName(set.setTypeId) },
          ...(set.band ? [{ field: "Band", before: null, after: set.band.label }] : []),
          ...(set.incompleteReasonId === null ? [] : [{ field: "Why incomplete", before: null, after: reasonName(set.incompleteReasonId) }]),
        ],
        edits: [{ op: "create", type: "Set", ref: set.key, fields }],
        needs: [],
      });
    } else if (old) {
      const fields: Record<string, unknown> = {};
      if (set.setTypeId !== old.setTypeId) fields.setTypeId = set.setTypeId;
      if ((set.band?.id ?? null) !== (old.band?.id ?? null)) fields.bandId = set.band?.id ?? null;
      // A draft kept by an older page has no band or reason: read it as none.
      if ((set.incompleteReasonId ?? null) !== (old.incompleteReasonId ?? null)) fields.incompleteReasonId = set.incompleteReasonId ?? null;
      const position = positions.get(set.key)!;
      if (position !== old.position) fields.position = position;
      if (Object.keys(fields).length > 0) {
        const lines = diffLines([
          ["Set type", typeName(old.setTypeId), typeName(set.setTypeId)],
          ["Band", old.band?.label ?? null, set.band?.label ?? null],
          ["Why incomplete", reasonName(old.incompleteReasonId), reasonName(set.incompleteReasonId)],
          ["Place in the show", `Set ${base.sets.findIndex((s) => s.key === set.key) + 1}`, title],
        ]);
        sets.push({ key: set.key, kind: "changed", title, lines, edits: [{ op: "update", type: "Set", id: set.id, rev: old.rev, fields }], needs: [] });
      }
    }
    segments.push(...segmentChanges(ctx, old ?? null, set, set.id === null ? { ref: set.key } : set.id, set.id === null ? [set.key] : [], workKindId));
  });
  // A deleted set needs only the rows that have a change of their own (a row that did not change cannot be in it).
  const known = new Set(segments.map((c) => c.key));
  return [...sets, ...segments, ...deleted.map((c) => ({ ...c, needs: c.needs.filter((key) => known.has(key)) }))];
}
