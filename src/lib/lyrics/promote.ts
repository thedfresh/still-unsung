import type { Edit } from "@/lib/changes/draft-change";
import { promotionRefusal, type PromotionNames } from "@/lib/data/wording/promote";

/**
 * Promote variants into a new version (HSA-375; decided in the correction to question 5 and in
 * round 4 of the lyrics design review). Pure: no database, no React. The builder
 * `promoteVariantsEdits` (`src/lib/data/compound/lyrics.ts`, the MCP `promote_variants`) and the
 * lyric page's promote flow (HSA-376) read the same plan and send the same edits.
 *
 * - The new words version is filled from the old one: its places, passages, stanza ticks and
 *   words, with each promoted variant's words put in at its passage. A passage a variant leaves
 *   out gets no place. Two variants that give one passage different words need a choice (`words`).
 * - It is based on the old version, with words taken from his performances, cited by recording.
 *   Nothing else is copied, so it starts private. The standard version changes only when the
 *   input asks for it (`standard`, HSA-376); that moves no other row.
 * - A full row ticks every promoted variant and no other variant of the old version: it moves,
 *   and the promoted ticks go. A partial row ticks only some of them, or all of them and another
 *   variant: it stays ("leave") unless the choice moves it with a rendition for each passage where
 *   he sang the old version's words. A moved partial row loses every tick of the old version.
 * - Variants stay on the old version, even when no row ticks them any more.
 */

export type PassageChange = "CHANGED" | "ADDED" | "LEFT_OUT";

/** One place of the old version, in order. */
export interface SourcePlace {
  passageId: number;
  wording: string | null;
  startsStanza: boolean;
}

export interface SourceVariant {
  id: number;
  name: string;
  passages: ReadonlyArray<{ passageId: number; change: PassageChange; wording: string | null }>;
}

/** A row's tick on a variant (a `SegmentVariant`). */
export interface SourceTick {
  id: number;
  rev: number;
  variantId: number;
}

/** A row (a segment) whose words version is the old version, with its rev and its ticks. */
export interface SourceRow {
  segmentId: number;
  rev: number;
  ticks: readonly SourceTick[];
}

/** What the plan reads of the old version. */
export interface PromoteSource {
  workId: number;
  /** The work's `rev`: "make this the standard version" updates the work. */
  workRev: number;
  versionId: number;
  /** The names of the work's versions: a new version takes a name none of them has. */
  versionNames?: readonly string[];
  places: readonly SourcePlace[];
  /** Every variant of the old version. */
  variants: readonly SourceVariant[];
  /** The rows that tick at least one of the promoted variants, in show order. */
  rows: readonly SourceRow[];
}

/** One place of the new version, in order. */
export interface NewPlace extends SourcePlace {
  /** The promoted variants that changed it. */
  changedBy: number[];
  /** True when `words` gave its words by hand. */
  edited: boolean;
}

export interface RowPlan {
  segmentId: number;
  rev: number;
  kind: "full" | "partial";
  /** The ticks on promoted variants: a move removes them. */
  promotedTicks: SourceTick[];
  /** The promoted variants the row does not tick (a partial row). */
  missing: number[];
  /** The ticks on other variants of the old version: a partial row that moves loses them. */
  lost: SourceTick[];
  /** The passages where he sang the old version's words: "move" needs a rendition for each. */
  renditionPassages: number[];
}

/** What happens to one partial row. */
export type RowChoice = "leave" | { move: true; renditions: ReadonlyArray<{ passageId: number; description: string }> };

/** The new version's own facts. */
export interface NewVersionInput {
  name: string;
  displayName?: string;
  /** The recordings his words are cited from (VERSION_WORDING), each with its place ("set n, row n"). */
  recordings?: ReadonlyArray<{ recordingId: number; place?: string }>;
  /** True: the new version becomes the work's standard version (HSA-376). Off by default; it moves no other row. */
  standard?: boolean;
}

/** The rows a promotion was reviewed with, by segment ID: the save refuses when its plan has other rows. */
export interface ReviewedRows {
  full: readonly number[];
  partial: readonly number[];
}

export interface PromotionPlan {
  places: NewPlace[];
  /** The passages a promoted variant leaves out, with no place in the new version. */
  leftOut: number[];
  /** Passages two promoted variants give different words, with no choice in `words`. */
  clashes: Array<{ passageId: number; variantIds: number[] }>;
  full: RowPlan[];
  partial: RowPlan[];
  /** The promoted variants that no row ticks after the save, with every partial row left. They stay on the old version. */
  unused: number[];
}

/** The ref of the new version in the edits: what points at it uses `{ ref }`. */
export const PROMOTED_VERSION_REF = "promoted-version";

const unique = (ids: Iterable<number>) => [...new Set(ids)];

/** What one variant entry does to its passage: leaves it out, or gives it words (null: not known). */
const outcomeKey = (change: { change: PassageChange; wording: string | null }) => JSON.stringify(change.change === "LEFT_OUT" ? ["out"] : ["words", change.wording]);

/**
 * The places of the new version. `words` gives a passage's words by hand: a choice between two
 * variants, or an edit. A passage that a promoted variant adds and the old version does not place
 * goes at the end, in the order of the variants.
 */
export function promotedPlaces(source: PromoteSource, variantIds: readonly number[], words: ReadonlyMap<number, string>): Pick<PromotionPlan, "places" | "leftOut" | "clashes"> {
  const promoted = source.variants.filter((variant) => variantIds.includes(variant.id));
  const changesOf = new Map<number, Array<{ variantId: number; change: PassageChange; wording: string | null }>>();
  for (const variant of promoted) {
    for (const change of variant.passages) {
      const list = changesOf.get(change.passageId) ?? [];
      list.push({ variantId: variant.id, ...change });
      changesOf.set(change.passageId, list);
    }
  }
  const clashes: PromotionPlan["clashes"] = [];
  const leftOut: number[] = [];
  // The words a variant gives a passage. A variant that names a passage with no words gives none: they are not known.
  const wordsOf = new Map<number, string | null>();
  for (const [passageId, changes] of changesOf) {
    if (words.has(passageId)) continue;
    if (new Set(changes.map(outcomeKey)).size > 1) clashes.push({ passageId, variantIds: changes.map((c) => c.variantId) });
    else if (changes[0].change === "LEFT_OUT") leftOut.push(passageId);
    else wordsOf.set(passageId, changes[0].wording);
  }
  const changedBy = (passageId: number) => (changesOf.get(passageId) ?? []).map((c) => c.variantId);
  const placeOf = (place: SourcePlace): NewPlace | null => {
    const { passageId } = place;
    if (words.has(passageId)) return { ...place, wording: words.get(passageId)!, changedBy: changedBy(passageId), edited: true };
    if (leftOut.includes(passageId)) return null;
    return { ...place, wording: wordsOf.has(passageId) ? wordsOf.get(passageId)! : place.wording, changedBy: changedBy(passageId), edited: false };
  };
  const places: NewPlace[] = [];
  const placed = new Set<number>();
  for (const place of source.places) {
    placed.add(place.passageId);
    const made = placeOf(place);
    if (made) places.push(made);
  }
  for (const variant of promoted) {
    for (const change of variant.passages) {
      if (placed.has(change.passageId) || change.change !== "ADDED") continue;
      placed.add(change.passageId);
      const made = placeOf({ passageId: change.passageId, wording: null, startsStanza: true });
      if (made) places.push(made);
    }
  }
  return { places, leftOut, clashes };
}

/** The rows that tick a promoted variant, each full or partial, in the order given. */
export function planRows(source: PromoteSource, variantIds: readonly number[]): RowPlan[] {
  const promoted = new Set(variantIds);
  const passagesOf = new Map(source.variants.map((variant) => [variant.id, variant.passages.map((p) => p.passageId)]));
  const placeOrder = new Map<number, number>();
  source.places.forEach((place, i) => {
    if (!placeOrder.has(place.passageId)) placeOrder.set(place.passageId, i);
  });
  const inOrder = (ids: number[]) => [...ids].sort((a, b) => (placeOrder.get(a) ?? Infinity) - (placeOrder.get(b) ?? Infinity) || a - b);
  return source.rows
    .filter((row) => row.ticks.some((tick) => promoted.has(tick.variantId)))
    .map((row): RowPlan => {
      const promotedTicks = row.ticks.filter((tick) => promoted.has(tick.variantId));
      const ticked = new Set(promotedTicks.map((tick) => tick.variantId));
      const missing = variantIds.filter((id) => !ticked.has(id));
      const lost = row.ticks.filter((tick) => !promoted.has(tick.variantId));
      // He sang the variant's words where the row ticks one that changes the passage.
      const sung = new Set([...ticked].flatMap((id) => passagesOf.get(id) ?? []));
      // Only a passage the old version places has old words he could sing: a passage a variant adds has none.
      const renditionPassages = inOrder(unique(missing.flatMap((id) => passagesOf.get(id) ?? [])).filter((id) => placeOrder.has(id) && !sung.has(id)));
      return { segmentId: row.segmentId, rev: row.rev, kind: missing.length === 0 && lost.length === 0 ? "full" : "partial", promotedTicks, missing, lost, renditionPassages };
    });
}

/** The whole plan. With no choice, every partial row stays. */
export function planPromotion(source: PromoteSource, variantIds: readonly number[], words: ReadonlyMap<number, string> = new Map()): PromotionPlan {
  const rows = planRows(source, variantIds);
  const full = rows.filter((row) => row.kind === "full");
  const partial = rows.filter((row) => row.kind === "partial");
  // After the save, only the partial rows that stay still tick a promoted variant.
  const stillTicked = new Set(partial.flatMap((row) => row.promotedTicks.map((tick) => tick.variantId)));
  return { ...promotedPlaces(source, variantIds, words), full, partial, unused: variantIds.filter((id) => !stillTicked.has(id)) };
}

/** The variants that stay ticked when the choices move some partial rows too. */
export function unusedAfter(plan: PromotionPlan, variantIds: readonly number[], choices: ReadonlyMap<number, RowChoice>): number[] {
  const staying = plan.partial.filter((row) => (choices.get(row.segmentId) ?? "leave") === "leave");
  const stillTicked = new Set(staying.flatMap((row) => row.promotedTicks.map((tick) => tick.variantId)));
  return variantIds.filter((id) => !stillTicked.has(id));
}

const sameIds = (a: readonly number[], b: readonly number[]) => a.length === b.length && [...a].sort((x, y) => x - y).every((id, i) => id === [...b].sort((x, y) => x - y)[i]);

/** True when the plan's full and partial rows are the rows that were reviewed. */
const sameRows = (reviewed: ReviewedRows, plan: PromotionPlan) => sameIds(reviewed.full, plan.full.map((r) => r.segmentId)) && sameIds(reviewed.partial, plan.partial.map((r) => r.segmentId));

/**
 * Why the promotion cannot be built, in words (`promotionRefusal`); empty when it can. `names`
 * reads a passage's label, a variant's name and a row's line from the records.
 */
export function promotionProblems(
  source: PromoteSource,
  plan: PromotionPlan,
  input: { variantIds: readonly number[]; version: NewVersionInput; words: ReadonlyMap<number, string>; choices: ReadonlyMap<number, RowChoice>; reviewed?: ReviewedRows },
  names: PromotionNames,
): string[] {
  const problems: string[] = [];
  const name = input.version.name.trim();
  if (name === "") problems.push(promotionRefusal.noName());
  else if ((source.versionNames ?? []).some((taken) => taken.trim().toLowerCase() === name.toLowerCase())) problems.push(promotionRefusal.nameTaken(name));
  if (input.reviewed && !sameRows(input.reviewed, plan)) problems.push(promotionRefusal.rowsChanged());
  for (const clash of plan.clashes) {
    problems.push(promotionRefusal.clash(clash.variantIds.map(names.variant), names.passage(clash.passageId)));
  }
  const known = new Set([...source.places.map((p) => p.passageId), ...source.variants.filter((v) => input.variantIds.includes(v.id)).flatMap((v) => v.passages.map((p) => p.passageId))]);
  for (const [passageId, text] of input.words) {
    if (!known.has(passageId)) problems.push(promotionRefusal.wordsForUnknownPassage(names.passage(passageId)));
    else if (text.trim() === "") problems.push(promotionRefusal.emptyWords(names.passage(passageId)));
  }
  const partial = new Map(plan.partial.map((row) => [row.segmentId, row]));
  for (const [segmentId, choice] of input.choices) {
    const row = partial.get(segmentId);
    const line = names.row(segmentId);
    if (!row) {
      const full = plan.full.some((r) => r.segmentId === segmentId);
      problems.push(full ? promotionRefusal.choiceForFullRow(line) : promotionRefusal.choiceForOtherRow(line));
      continue;
    }
    if (choice === "leave") continue;
    const given = new Map<number, string>();
    for (const rendition of choice.renditions) {
      if (!row.renditionPassages.includes(rendition.passageId)) problems.push(promotionRefusal.renditionNotNeeded(line, names.passage(rendition.passageId)));
      else if (given.has(rendition.passageId)) problems.push(promotionRefusal.renditionTwice(line, names.passage(rendition.passageId)));
      given.set(rendition.passageId, rendition.description.trim());
    }
    const missing = row.renditionPassages.filter((id) => (given.get(id) ?? "") === "");
    if (missing.length > 0) problems.push(promotionRefusal.renditionMissing(line, missing.map(names.passage)));
  }
  return problems;
}

/**
 * The edits of the promotion, in the shape of the shared save, for one changeset: the new version
 * and its "based on" entry, the work's standard version when asked, its places, its citations, then each moved row (its ticks removed, its
 * words version set, and its renditions). Nothing else changes.
 */
export function promotionEdits(source: PromoteSource, plan: PromotionPlan, version: NewVersionInput, choices: ReadonlyMap<number, RowChoice>): Edit[] {
  const ref = { ref: PROMOTED_VERSION_REF };
  const edits: Edit[] = [];
  const displayName = version.displayName?.trim() ?? "";
  edits.push({
    op: "create",
    type: "Version",
    ref: PROMOTED_VERSION_REF,
    fields: { workId: source.workId, name: version.name.trim(), versionOf: "WORDS", wordsFrom: "PERFORMANCES", ...(displayName === "" ? {} : { displayName }) },
  });
  edits.push({ op: "create", type: "VersionBasis", fields: { versionId: ref, basedOnId: source.versionId } });
  if (version.standard === true) edits.push({ op: "update", type: "Work", id: source.workId, rev: source.workRev, fields: { displayVersionId: ref } });
  plan.places.forEach((place, i) => {
    edits.push({ op: "create", type: "VersionPassage", fields: { versionId: ref, position: i + 1, passageId: place.passageId, wording: place.wording, startsStanza: place.startsStanza } });
  });
  for (const recording of version.recordings ?? []) {
    const place = recording.place?.trim() ?? "";
    edits.push({ op: "create", type: "Citation", fields: { entityId: ref, aspect: "VERSION_WORDING", recordingId: recording.recordingId, ...(place === "" ? {} : { place }) } });
  }
  const moved = [
    ...plan.full.map((row) => ({ row, ticks: row.promotedTicks, renditions: [] as ReadonlyArray<{ passageId: number; description: string }> })),
    ...plan.partial.flatMap((row) => {
      const choice = choices.get(row.segmentId) ?? "leave";
      return choice === "leave" ? [] : [{ row, ticks: [...row.promotedTicks, ...row.lost], renditions: choice.renditions }];
    }),
  ];
  for (const { row, ticks, renditions } of moved) {
    for (const tick of ticks) edits.push({ op: "delete", type: "SegmentVariant", id: tick.id, rev: tick.rev });
    edits.push({ op: "update", type: "Segment", id: row.segmentId, rev: row.rev, fields: { wordsVersionId: ref } });
    for (const rendition of renditions) {
      edits.push({ op: "create", type: "Rendition", fields: { segmentId: row.segmentId, passageId: rendition.passageId, description: rendition.description.trim() } });
    }
  }
  return edits;
}
