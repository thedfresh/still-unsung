import { variantInUseHead, variantMoveLockWords, variantRecordName } from "@/lib/data/wording/passages";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import type { LyricsDoc, PassageChange, StoredVariant, VariantDraft, VariantFields, VariantPassageDraft, VersionDraft } from "./draft";
import { addPassage, patchPassage } from "./draft-places";
import { newPassageLabel } from "./labels";

/**
 * The variants of a work's words versions, on the lyric page's draft (HSA-371). A variant belongs
 * to one words version and changes, adds or leaves out passages of it, each with its words. Rows
 * tick it in the show editor; the page lists those rows ("Used at"). While any row ticks it, its
 * version is locked (rule 29) and its delete waits (rule 35). Pure functions: no database, no
 * React. `variantChanges` (draft-variant-changes.ts) turns them into changes.
 */

/** The facts of a new variant: nothing known yet, a new record's page text and public mark. */
const NEW_VARIANT_FIELDS: Omit<VariantFields, "versionKey"> = {
  name: "",
  description: "",
  firstKnownFrom: null,
  origin: null,
  originCertainty: "CONFIRMED",
  ...NEW_RECORD_PANEL_FIELDS,
};

/** The facts of a variant that the page edits, and no more. */
export function variantFieldsOf(variant: VariantFields): VariantFields {
  const fields: VariantFields = { ...NEW_VARIANT_FIELDS, versionKey: variant.versionKey };
  for (const name of Object.keys(fields) as Array<keyof VariantFields>) Object.assign(fields, { [name]: variant[name] });
  return fields;
}

/** The facts a new variant starts from: for the review's "was" side. */
export const newVariantFields = (versionKey: string): VariantFields => ({ ...NEW_VARIANT_FIELDS, versionKey });

/** The variants of one version, in the draft's order. A deleted one stays until the draft saves. */
export const variantsOf = (doc: LyricsDoc, versionKey: string): VariantDraft[] => doc.variants.filter((variant) => variant.versionKey === versionKey);

/** The words versions a variant can belong to: the work's words versions that stay. */
export const variantVersionChoices = (doc: LyricsDoc): VersionDraft[] => doc.versions.filter((version) => version.versionOf === "WORDS" && !version.removed);

/** Declare a new variant of a version, with no name yet. Returns the draft and its key. */
export function declareVariant(doc: LyricsDoc, versionKey: string): { doc: LyricsDoc; key: string } {
  const seq = doc.seq + 1;
  const key = `var-new${seq}`;
  const variant: VariantDraft = { ...newVariantFields(versionKey), key, id: null, rev: 0, passages: [], removed: false };
  return { doc: { ...doc, variants: [...doc.variants, variant], seq }, key };
}

const patchOf = (doc: LyricsDoc, key: string, change: (variant: VariantDraft) => VariantDraft): LyricsDoc => ({
  ...doc,
  variants: doc.variants.map((variant) => (variant.key === key ? change(variant) : variant)),
});

/** Change facts of one variant: its name, description, where it is from, page text, public mark, or its version (a move). */
export const patchVariant = (doc: LyricsDoc, key: string, patch: Partial<VariantFields>): LyricsDoc => patchOf(doc, key, (variant) => ({ ...variant, ...patch }));

/** Add a passage the variant changes, adds or leaves out. It has no passage until one is picked. Returns its key. */
export function addVariantPassage(doc: LyricsDoc, key: string, change: PassageChange = "CHANGED"): { doc: LyricsDoc; key: string } {
  const seq = doc.seq + 1;
  const lineKey = `vpas-new${seq}`;
  const line: VariantPassageDraft = { key: lineKey, id: null, rev: 0, passageKey: null, change, wording: "" };
  return { doc: { ...patchOf(doc, key, (variant) => ({ ...variant, passages: [...variant.passages, line] })), seq }, key: lineKey };
}

/** The facts of a passage line that the page edits. */
export type VariantPassageFields = Pick<VariantPassageDraft, "passageKey" | "change" | "wording">;

/** Change one passage line. A passage left out has no words, so "Left out" clears them. */
export function patchVariantPassage(doc: LyricsDoc, key: string, lineKey: string, patch: Partial<VariantPassageFields>): LyricsDoc {
  return patchOf(doc, key, (variant) => ({
    ...variant,
    passages: variant.passages.map((line) => {
      if (line.key !== lineKey) return line;
      const next = { ...line, ...patch };
      return next.change === "LEFT_OUT" ? { ...next, wording: "" } : next;
    }),
  }));
}

/**
 * "Added" with "+ New passage": make a new verse of the work and pick it on the line. Its label is
 * the one code proposes (`newPassageLabel`: "verse 4" after three verses); the line shows it in a
 * field, so the curator can change it before the save (HSA-374).
 */
export function addNewPassageTo(doc: LyricsDoc, key: string, lineKey: string): LyricsDoc {
  const label = newPassageLabel("VERSE", doc.passages.filter((p) => !p.removed));
  const made = addPassage(doc, "VERSE");
  return patchVariantPassage(patchPassage(made.doc, made.key, { label }), key, lineKey, { passageKey: made.key });
}

/** Take a passage line off the variant. */
export const removeVariantPassage = (doc: LyricsDoc, key: string, lineKey: string): LyricsDoc =>
  patchOf(doc, key, (variant) => ({ ...variant, passages: variant.passages.filter((line) => line.key !== lineKey) }));

/** Delete a variant: a new one leaves the draft, a stored one is marked removed until the draft saves. */
export function removeVariant(doc: LyricsDoc, key: string): LyricsDoc {
  return { ...doc, variants: doc.variants.flatMap((v) => (v.key !== key ? [v] : v.id === null ? [] : [{ ...v, removed: true }])) };
}

/** Bring back a stored variant deleted in the draft. */
export const restoreVariant = (doc: LyricsDoc, key: string): LyricsDoc => patchOf(doc, key, (variant) => ({ ...variant, removed: false }));

/** The stored record of a variant of the draft; none for a new one. */
export const storedVariantOf = (variant: Pick<VariantDraft, "id">, stored: readonly StoredVariant[]): StoredVariant | undefined =>
  variant.id === null ? undefined : stored.find((s) => s.id === variant.id);

/** Why the variant's version is locked: rows tick it (rule 29). Null when it can move. */
export const variantMoveLock = (variant: Pick<VariantDraft, "id">, stored: readonly StoredVariant[]): string | null =>
  variantMoveLockWords(storedVariantOf(variant, stored)?.usedAt.length ?? 0);

/** A variant in words, for the page: its name, or "the new variant" while it has none. */
export const variantName = (variant: Pick<VariantDraft, "name">): string => variant.name.trim() || "the new variant";

/**
 * Why a variant cannot be deleted; null when it can. Rows that tick it refuse it in the save's own
 * words (rule 35: `variantInUseHead`, then the rows, which the page lists).
 */
export function variantDeleteRefusal(variant: Pick<VariantDraft, "id">, stored: readonly StoredVariant[]): string | null {
  const own = storedVariantOf(variant, stored);
  // The save names the stored variant: its stored name.
  return own && own.usedAt.length > 0 ? variantInUseHead(variantRecordName(own.name), own.usedAt.length) : null;
}
