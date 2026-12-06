import { diffLines, pageRows, word, wordsLine, type Change, type Edit } from "@/lib/changes/draft-change";
import { PASSAGE_CHANGE_OPTIONS } from "@/lib/data/wording/passages";
import { changedFields, orNull } from "@/lib/records/edit-values";
import { panelValues } from "@/lib/records/panel-edits";
import { valueOf, versionName, type LyricsDoc, type PassageChange, type VariantDraft, type VariantFields, type VariantPassageDraft } from "./draft";
import { passageName } from "./draft-places";
import { newVariantFields, variantFieldsOf, variantName } from "./draft-variants";
import type { Relabel } from "./labels";

/**
 * The changes of a lyric page's variants (HSA-371), for the shared save. A new variant is a
 * `create` with its key as `ref`; its passage lines point at that `ref`. A changed variant is one
 * update; a move to another version is a change of `versionId`, which the save refuses while rows
 * tick it (rule 29). A deleted variant goes with its passage lines, notes and citations, a delete
 * with parts, which the save refuses while rows tick it (rule 35). Pure: no database, no React.
 */

/** A version, a passage or a variant as the save takes it: its ID, or its `ref` while it is new. */
const recordValue = (doc: LyricsDoc, list: "versions" | "passages", key: string | null) => {
  const found = key === null ? undefined : (doc[list] as Array<{ key: string; id: number | null }>).find((r) => r.key === key);
  return found ? valueOf(found) : null;
};

function variantColumns(doc: LyricsDoc, v: VariantFields): Record<string, unknown> {
  return {
    versionId: recordValue(doc, "versions", v.versionKey),
    name: v.name.trim(),
    description: orNull(v.description),
    firstKnownFromId: v.firstKnownFrom?.kind === "person" ? v.firstKnownFrom.id : null,
    firstKnownFromBandId: v.firstKnownFrom?.kind === "band" ? v.firstKnownFrom.id : null,
    originId: v.origin?.id ?? null,
    originCertainty: v.originCertainty,
    ...panelValues(v),
  };
}

/** The review rows of a variant, in the order of its form. */
function variantRows(doc: LyricsDoc, v: VariantFields): Array<[string, string | null]> {
  const version = doc.versions.find((other) => other.key === v.versionKey);
  return [
    ["Name", orNull(v.name)],
    ["Of the version", version ? versionName(version) : null],
    ["Description", orNull(v.description)],
    ["First known from", v.firstKnownFrom?.label ?? null],
    ["Origin", v.origin?.label ?? null],
    ["How sure of the origin", word(v.originCertainty)],
    ...pageRows(v),
  ];
}

/** The problem that stops a variant from saving, in words; null when none. */
function variantProblem(doc: LyricsDoc, v: VariantDraft): string | null {
  if (v.name.trim() === "") return "Give the variant a name.";
  const version = doc.versions.find((other) => other.key === v.versionKey);
  if (!version || version.removed || version.versionOf !== "WORDS") return "Pick the words version it belongs to.";
  return null;
}

/** The change of one variant's own facts: new, changed, or none. */
function variantChange(base: LyricsDoc, work: LyricsDoc, v: VariantDraft): Change | null {
  const title = `Variant: ${variantName(v)}`;
  const error = variantProblem(work, v);
  const problem = error ? { error } : {};
  const columns = variantColumns(work, v);
  if (v.id === null) {
    const version = work.versions.find((other) => other.key === v.versionKey);
    const fields = { versionId: columns.versionId, name: columns.name, ...changedFields(columns, variantColumns(work, newVariantFields(v.versionKey))) };
    const now = variantRows(work, v);
    const blank = variantRows(work, newVariantFields(v.versionKey));
    const lines = diffLines(now.map(([field, after], i) => [field, i < 2 ? null : blank[i][1], after]));
    const needs = version && version.id === null ? [version.key] : [];
    return { key: v.key, kind: "new", title, lines, edits: [{ op: "create", type: "Variant", ref: v.key, fields }], needs, ...problem };
  }
  const old = base.variants.find((other) => other.key === v.key);
  if (!old) return null;
  const fields = changedFields(columns, variantColumns(base, variantFieldsOf(old)));
  if (Object.keys(fields).length === 0 && !error) return null;
  const was = variantRows(base, old);
  const now = variantRows(work, v);
  const edits: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "Variant", id: v.id, rev: old.rev, fields }];
  const target = work.versions.find((other) => other.key === v.versionKey);
  const needs = target && target.id === null ? [target.key] : [];
  return { key: v.key, kind: "changed", title, lines: diffLines(was.map(([field, before], i) => [field, before, now[i][1]])), edits, needs, ...problem };
}

/** How a line treats its passage, in words: "Changed", "Added", "Left out". */
const howWords = (change: PassageChange): string => PASSAGE_CHANGE_OPTIONS.find(([value]) => value === change)?.[1] ?? change;

const lineColumns = (doc: LyricsDoc, line: VariantPassageDraft): Record<string, unknown> => ({
  passageId: recordValue(doc, "passages", line.passageKey),
  change: line.change,
  wording: line.change === "LEFT_OUT" ? null : orNull(line.wording),
});

function lineRows(doc: LyricsDoc, line: VariantPassageDraft, relabels: ReadonlyArray<Relabel<string>>): Array<[string, string | null]> {
  const passage = doc.passages.find((p) => p.key === line.passageKey);
  return [
    ["Passage", passage ? passageName(passage, relabels) : null],
    ["How", howWords(line.change)],
    ["Its words", line.change === "LEFT_OUT" ? null : wordsLine(line.wording)],
  ];
}

/**
 * The stored lines that must be deleted and made again (HSA-374): a line whose passage changes to
 * the stored passage of another of the variant's lines. A variant names a passage once
 * (`@@unique([variantId, passageId])`), so an update in place would meet the other line, as in a
 * swap of two lines' passages.
 */
function linesToRemake(baseLines: readonly VariantPassageDraft[], lines: readonly VariantPassageDraft[]): Set<string> {
  const storedAt = new Map(baseLines.filter((line) => line.passageKey !== null).map((line) => [line.passageKey!, line.key]));
  const baseOf = new Map(baseLines.map((line) => [line.key, line]));
  return new Set(
    lines.flatMap((line) => {
      const old = baseOf.get(line.key);
      if (line.id === null || !old || line.passageKey === old.passageKey || line.passageKey === null) return [];
      const holder = storedAt.get(line.passageKey);
      return holder !== undefined && holder !== line.key ? [line.key] : [];
    }),
  );
}

/**
 * The changes of one variant's passage lines, in the order their edits run: removed lines first,
 * so a passage taken off and named again never meets itself; then the lines changed in place; then
 * the lines made again (the first one deletes them all) and the new lines.
 */
function lineChanges(base: LyricsDoc, work: LyricsDoc, v: VariantDraft, relabels: ReadonlyArray<Relabel<string>>): Change[] {
  const baseLines = base.variants.find((other) => other.key === v.key)?.passages ?? [];
  const baseOf = new Map(baseLines.map((line) => [line.key, line]));
  const remake = linesToRemake(baseLines, v.passages);
  const name = variantName(v);
  const removed: Change[] = [];
  const kept = new Set(v.passages.map((line) => line.key));
  for (const old of baseLines) {
    if (kept.has(old.key)) continue;
    removed.push({
      key: old.key,
      kind: "removed",
      title: `Variant ${name}: passage it changes`,
      lines: diffLines(lineRows(base, old, []).map(([field, before]) => [field, before, null])),
      edits: [{ op: "delete", type: "VariantPassage", id: old.id!, rev: old.rev, withParts: true }],
      needs: [],
    });
  }
  const updated: Change[] = [];
  const remade: Change[] = [];
  const created: Change[] = [];
  v.passages.forEach((line, i) => {
    const passage = work.passages.find((p) => p.key === line.passageKey);
    const twice = line.passageKey !== null && v.passages.findIndex((other) => other.passageKey === line.passageKey) < i;
    const error =
      passage === undefined || passage.removed ? { error: "Pick the passage it changes." } : twice ? { error: `It names ${passageName(passage, relabels)} twice. Keep one line for each passage.` } : {};
    const title = `Variant ${name}: ${passage ? passageName(passage, relabels) : "a passage"}`;
    const columns = lineColumns(work, line);
    const needs = [v, ...(passage ? [passage] : [])].filter((r) => r.id === null).map((r) => r.key);
    if (line.id === null) {
      const lines = diffLines(lineRows(work, line, relabels).map(([field, after]) => [field, null, after]));
      created.push({ key: line.key, kind: "new", title, lines, edits: [{ op: "create", type: "VariantPassage", fields: { variantId: valueOf(v), ...columns } }], needs, ...error });
      return;
    }
    const old = baseOf.get(line.key);
    if (!old) return;
    const fields = changedFields(columns, lineColumns(base, old));
    if (Object.keys(fields).length === 0 && !("error" in error)) return;
    const was = lineRows(base, old, []);
    const now = lineRows(work, line, relabels);
    const lines = diffLines(was.map(([field, before], j) => [field, before, now[j][1]]));
    if (remake.has(line.key)) {
      remade.push({ key: line.key, kind: "changed", title, lines, edits: [{ op: "create", type: "VariantPassage", fields: { variantId: valueOf(v), ...columns } }], needs, ...error });
      return;
    }
    const edits: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "VariantPassage", id: line.id, rev: old.rev, fields }];
    updated.push({ key: line.key, kind: "changed", title, lines, edits, needs, ...error });
  });
  // Every line made again is deleted before the first is made: a swap frees both passages first.
  const [first, ...others] = remade;
  const deletes: Edit[] = baseLines.filter((line) => remake.has(line.key)).map((line) => ({ op: "delete", type: "VariantPassage", id: line.id!, rev: line.rev, withParts: true }));
  const remadeChanges = first ? [{ ...first, edits: [...deletes, ...first.edits] }, ...others.map((change) => ({ ...change, needs: [...change.needs, first.key] }))] : [];
  return [...removed, ...updated, ...remadeChanges, ...created];
}

/** The delete of a stored variant, with its passage lines, notes and citations. */
const variantRemoval = (old: VariantDraft): Change => ({
  key: old.key,
  kind: "removed",
  title: `Variant: ${variantName(old)}`,
  lines: [{ field: "Name", before: variantName(old), after: null }],
  edits: [{ op: "delete", type: "Variant", id: old.id!, rev: old.rev, withParts: true }],
  needs: [],
});

/**
 * Every change of the variants: the new ones, the changed ones (a move too), the passage lines of
 * the ones that stay, and the deleted ones. A deleted variant's lines go with its delete.
 */
export function variantChanges(base: LyricsDoc, work: LyricsDoc, relabels: ReadonlyArray<Relabel<string>>): { variants: Change[]; lines: Change[]; removals: Change[] } {
  const baseOf = new Map(base.variants.map((v) => [v.key, v]));
  const kept = work.variants.filter((v) => !v.removed);
  return {
    variants: kept.flatMap((v) => variantChange(base, work, v) ?? []),
    lines: kept.flatMap((v) => lineChanges(base, work, v, relabels)),
    removals: work.variants.filter((v) => v.removed && baseOf.has(v.key)).map((v) => variantRemoval(baseOf.get(v.key)!)),
  };
}
