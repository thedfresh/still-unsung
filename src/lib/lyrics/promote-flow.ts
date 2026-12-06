import type { PromoteVariantsInput } from "@/lib/validation/lyrics";
import { planPromotion, planRows, type PromoteSource, type PromotionPlan, type RowChoice } from "./promote";

/**
 * The lyric page's promote flow (HSA-376; round 4 of the lyrics design review): what the curator
 * chose in its three steps, and the one input it sends. Pure: no database, no React. The plan is
 * `planPromotion` of the shared planner; the page never decides which rows move.
 */

/** A recording the new version cites for his words, with its place ("set 1, row 2") and its label on the page. */
export interface CitedRecording {
  recordingId: number;
  place: string;
  label: string;
}

/** What one partial row does: it stays, or it moves with a rendition description for each passage the plan names. */
export interface RowMove {
  move: boolean;
  /** A rendition's description, by passage ID. */
  renditions: Record<string, string>;
}

/** Every choice of the flow. */
export interface PromoteChoices {
  variantIds: number[];
  name: string;
  /** "Make this the standard version": off by default. */
  standard: boolean;
  recordings: CitedRecording[];
  /** A passage's words in the new version, by passage ID: a choice between two variants, or an edit. */
  words: Record<string, string>;
  /** What each partial row does, by segment ID. A row with no entry stays. */
  rows: Record<string, RowMove>;
}

export const startChoices = (variantIds: readonly number[], recordings: readonly CitedRecording[]): PromoteChoices => ({
  variantIds: [...variantIds],
  name: "",
  standard: false,
  recordings: [...recordings],
  words: {},
  rows: {},
});

const wordsMap = (words: Record<string, string>) => new Map(Object.entries(words).map(([key, value]) => [Number(key), value]));

/** The plan of the choices: the shared planner, with the words given. */
export const planOf = (source: PromoteSource, choices: PromoteChoices): PromotionPlan => planPromotion(source, choices.variantIds, wordsMap(choices.words));

/** The choice of each partial row, in the shape of the shared planner. */
export function rowChoicesOf(plan: PromotionPlan, choices: PromoteChoices): Map<number, RowChoice> {
  const out = new Map<number, RowChoice>();
  for (const row of plan.partial) {
    const move = choices.rows[String(row.segmentId)];
    if (!move?.move) continue;
    out.set(row.segmentId, { move: true, renditions: row.renditionPassages.map((passageId) => ({ passageId, description: move.renditions[String(passageId)] ?? "" })) });
  }
  return out;
}

/**
 * What the page sends: the same fields as the MCP `preview_action` `promote_variants`. A row left
 * as it is sends no choice; "leave" and no choice are the same to the builder.
 */
export function promoteInputOf(source: PromoteSource, choices: PromoteChoices): Omit<PromoteVariantsInput, "evidence"> {
  const plan = planOf(source, choices);
  const moves = new Map([...rowChoicesOf(plan, choices)].map(([segmentId, choice]) => [segmentId, choice === "leave" ? choice : { move: true as const, renditions: [...choice.renditions] }]));
  return {
    variantIds: [...choices.variantIds],
    version: {
      name: choices.name,
      ...(choices.recordings.length > 0 ? { recordings: choices.recordings.map((r) => ({ recordingId: r.recordingId, ...(r.place.trim() === "" ? {} : { place: r.place.trim() }) })) } : {}),
      ...(choices.standard ? { standard: true } : {}),
    },
    // The rows the curator reviewed: the save is refused when its plan has others.
    reviewed: { full: plan.full.map((row) => row.segmentId), partial: plan.partial.map((row) => row.segmentId) },
    ...(Object.keys(choices.words).length > 0 ? { words: { ...choices.words } } : {}),
    ...(moves.size > 0 ? { choices: Object.fromEntries([...moves].map(([segmentId, choice]) => [String(segmentId), choice])) } : {}),
  };
}

/**
 * Set a passage's words by hand. Words that equal what the plan gives without the edit clear it,
 * so the place is not marked "edited". A passage two variants word differently keeps any text:
 * it needs one.
 */
export function editWords(source: PromoteSource, choices: PromoteChoices, passageId: number, text: string): PromoteChoices {
  const key = String(passageId);
  const rest = Object.fromEntries(Object.entries(choices.words).filter(([k]) => k !== key));
  const without = planPromotion(source, choices.variantIds, wordsMap(rest));
  const clash = without.clashes.some((c) => c.passageId === passageId);
  const planned = without.places.find((place) => place.passageId === passageId)?.wording ?? null;
  return { ...choices, words: !clash && text === (planned ?? "") ? rest : { ...rest, [key]: text } };
}

/** The words each variant in a clash gives the passage, for "use these words". A variant that leaves it out gives none. */
export function clashTexts(source: PromoteSource, clash: { passageId: number; variantIds: readonly number[] }): Array<{ variantId: number; name: string; wording: string }> {
  return clash.variantIds.flatMap((variantId) => {
    const variant = source.variants.find((v) => v.id === variantId);
    const change = variant?.passages.find((p) => p.passageId === clash.passageId);
    return variant && change && change.change !== "LEFT_OUT" && change.wording !== null ? [{ variantId, name: variant.name, wording: change.wording }] : [];
  });
}

/** Move every partial row, or leave every one ("Move all", "Leave all"). Renditions already written stay. */
export function setAllRows(plan: PromotionPlan, choices: PromoteChoices, move: boolean): PromoteChoices {
  const rows = { ...choices.rows };
  for (const row of plan.partial) rows[String(row.segmentId)] = { move, renditions: rows[String(row.segmentId)]?.renditions ?? {} };
  return { ...choices, rows };
}

/** Move one partial row, or leave it. */
export const setRow = (choices: PromoteChoices, segmentId: number, move: boolean): PromoteChoices => ({
  ...choices,
  rows: { ...choices.rows, [String(segmentId)]: { move, renditions: choices.rows[String(segmentId)]?.renditions ?? {} } },
});

/** A moved row's rendition description at one passage. */
export function setRendition(choices: PromoteChoices, segmentId: number, passageId: number, description: string): PromoteChoices {
  const row = choices.rows[String(segmentId)] ?? { move: true, renditions: {} };
  return { ...choices, rows: { ...choices.rows, [String(segmentId)]: { ...row, renditions: { ...row.renditions, [String(passageId)]: description } } } };
}

/**
 * The counts of the tick bar (step 1): the rows that tick every ticked variant and no other variant
 * of the version, and the rows that tick only some. Read from each stored variant's "Used at" with
 * the shared planner's rule (`planRows`), so the bar and the save count the same way.
 */
export function tickCounts(variants: ReadonlyArray<{ id: number; usedAt: ReadonlyArray<{ segmentId: number }> }>, ticked: readonly number[]): { full: number; partial: number } {
  if (ticked.length === 0) return { full: 0, partial: 0 };
  const ticksOf = new Map<number, number[]>();
  for (const variant of variants) {
    for (const row of variant.usedAt) ticksOf.set(row.segmentId, [...(ticksOf.get(row.segmentId) ?? []), variant.id]);
  }
  const source: PromoteSource = {
    workId: 0,
    workRev: 0,
    versionId: 0,
    places: [],
    variants: variants.map((v) => ({ id: v.id, name: "", passages: [] })),
    rows: [...ticksOf].map(([segmentId, ids]) => ({ segmentId, rev: 0, ticks: ids.map((variantId) => ({ id: 0, rev: 0, variantId })) })),
  };
  const rows = planRows(source, ticked);
  return { full: rows.filter((r) => r.kind === "full").length, partial: rows.filter((r) => r.kind === "partial").length };
}
