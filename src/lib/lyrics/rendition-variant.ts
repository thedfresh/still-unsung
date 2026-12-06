import type { Edit } from "@/lib/changes/draft-change";
import { renditionVariantLoss, renditionVariantRefusal, variantDescriptionOf } from "@/lib/data/wording/rendition-variant";
import { panelValues } from "@/lib/records/panel-edits";
import type { PassageChange } from "./variant-types";

/**
 * Turn a rendition into a variant (HSA-374; lyrics design review, question 4): a word change seen
 * again is a variant, and the rendition goes in the same save. The variant is new, or an existing
 * one of the row's words version ("Use variant … instead"). The row ticks it; the rendition's
 * citations, notes and mentions move to the variant; the rendition is deleted. One changeset, so
 * one Undo brings the rendition back. Pure: no database, no React. The builder
 * `renditionToVariantEdits` (`src/lib/data/compound/lyrics.ts`) reads the records and calls it, for
 * the MCP `preview_action` `rendition_to_variant` and for the lyric page.
 */

/** The ref of the new variant inside the edits. */
export const NEW_VARIANT_REF = "variant-from-rendition";

/** What a rendition's citation of one fact cites on the variant: the same fact, a variant's aspect. */
const VARIANT_ASPECT: Readonly<Record<string, string>> = {
  RENDITION_FIRST_KNOWN_FROM: "VARIANT_FIRST_KNOWN_FROM",
  RENDITION_ORIGIN: "VARIANT_ORIGIN",
};

/** The aspect a moved citation takes on the variant. A whole-record citation (null) stays whole. */
export const variantAspectOf = (aspect: string | null): string | null => (aspect === null ? null : (VARIANT_ASPECT[aspect] ?? aspect));

/** A version as the conversion reads it. */
export interface ConvertVersion {
  id: number;
  name: string;
  workId: number;
  versionOf: "WORDS" | "TUNE";
}

/** What the builder reads of the rendition, its row and what points at it. */
export interface ConvertSource {
  rendition: {
    id: number;
    rev: number;
    passageId: number | null;
    change: PassageChange | null;
    description: string;
    wording: string | null;
    firstKnownFromId: number | null;
    firstKnownFromBandId: number | null;
    originId: number | null;
    originCertainty: string;
    /** Its page text ("" for none) and public mark, which the new variant keeps. */
    pageText: string;
    publicMark: boolean;
    /** Which time of its passage (1 for the first), when it names one; else null. */
    time: number | null;
  };
  row: {
    id: number;
    rev: number;
    /** The work the row's words come from: its words-from work, else its work. */
    workId: number | null;
    wordsVersion: ConvertVersion | null;
    /** The variants it ticks. */
    ticks: readonly number[];
  };
  citations: ReadonlyArray<{ id: number; rev: number; aspect: string | null }>;
  attachments: ReadonlyArray<{ id: number; noteId: number }>;
  references: ReadonlyArray<{ id: number; rev: number; fromId: number; toId: number }>;
  /** The version the input names, when it names one. */
  version: ConvertVersion | null;
  /** The existing variant the input names, with the notes it carries already. */
  existing: { id: number; name: string; versionId: number; noteIds: readonly number[]; passages: ReadonlyArray<{ passageId: number; wording: string | null; change: PassageChange }> } | null;
}

/**
 * What a rendition has that the existing variant would not get (HSA-374 review): page text, a
 * private mark, a description, a first known from, an origin, which time, how the passage changed
 * (left out, added or changed) when the variant changes it another way, and words as sung that
 * differ from the variant's wording of the passage. Only "Make a new variant" keeps them. In words,
 * empty when nothing is lost.
 */
export function existingLosses(rendition: ConvertSource["rendition"], variantPassages: ReadonlyArray<{ passageId: number; wording: string | null; change: PassageChange }>): string[] {
  const line = rendition.passageId === null ? undefined : variantPassages.find((p) => p.passageId === rendition.passageId);
  const sung = rendition.wording?.trim() ?? "";
  return [
    ...(rendition.pageText.trim() !== "" ? [renditionVariantLoss.pageText] : []),
    ...(rendition.publicMark ? [] : [renditionVariantLoss.publicMark]),
    ...(rendition.description.trim() !== "" ? [renditionVariantLoss.description] : []),
    ...(rendition.firstKnownFromId !== null || rendition.firstKnownFromBandId !== null ? [renditionVariantLoss.firstKnownFrom] : []),
    ...(rendition.originId !== null ? [renditionVariantLoss.origin] : []),
    ...(rendition.time !== null ? [renditionVariantLoss.time] : []),
    ...(line && (rendition.change ?? "CHANGED") !== line.change ? [renditionVariantLoss.change] : []),
    ...(sung !== "" && (line?.wording ?? "").trim() !== sung ? [renditionVariantLoss.wording] : []),
  ];
}

/** What the curator or the agent chooses. */
export interface ConvertInput {
  /** The new variant's name. */
  name?: string;
  /** The words version, needed only when the row names none; it becomes the row's too. */
  versionId?: number;
  /** An existing variant of the row's words version to use instead of a new one. */
  existingVariantId?: number;
  /** The new variant's description; by default the rendition's, with its "which time". */
  description?: string;
}

/** The words version the variant belongs to: the row's, else the one the input names. */
export const targetVersion = (source: ConvertSource): ConvertVersion | null => source.row.wordsVersion ?? source.version;

/** Why the conversion cannot be built, in words; empty when it can. */
export function convertProblems(source: ConvertSource, input: ConvertInput): string[] {
  const problems: string[] = [];
  const name = input.name?.trim() ?? "";
  if (input.existingVariantId !== undefined && name !== "") problems.push(renditionVariantRefusal.nameAndExisting());
  else if (input.existingVariantId === undefined && name === "") problems.push(renditionVariantRefusal.noName());
  const own = source.row.wordsVersion;
  if (own !== null) {
    if (input.versionId !== undefined && input.versionId !== own.id) problems.push(renditionVariantRefusal.otherVersion(own.name));
  } else if (source.row.workId === null) {
    problems.push(renditionVariantRefusal.noWork());
  } else if (input.versionId === undefined) {
    problems.push(renditionVariantRefusal.noVersion());
  } else if (source.version === null) {
    problems.push(renditionVariantRefusal.unknownVersion(input.versionId));
  } else if (source.version.versionOf !== "WORDS") {
    problems.push(renditionVariantRefusal.notWords(source.version.name));
  } else if (source.version.workId !== source.row.workId) {
    problems.push(renditionVariantRefusal.otherWork(source.version.name));
  }
  const target = targetVersion(source);
  if (input.existingVariantId !== undefined) {
    if (source.existing === null) problems.push(renditionVariantRefusal.unknownVariant(input.existingVariantId));
    else if (target !== null && source.existing.versionId !== target.id) problems.push(renditionVariantRefusal.variantOfOtherVersion(source.existing.name, target.name));
    if (source.existing !== null) {
      const { passageId } = source.rendition;
      if (passageId !== null && !source.existing.passages.some((p) => p.passageId === passageId)) problems.push(renditionVariantRefusal.variantLacksPassage(source.existing.name));
      const lost = existingLosses(source.rendition, source.existing.passages);
      if (lost.length > 0) problems.push(renditionVariantRefusal.existingLoses(source.existing.name, lost));
    }
  }
  return problems;
}

/** The new variant's description: the input's, else the rendition's with its "which time" (`variantDescriptionOf`). */
export const convertDescription = (source: ConvertSource, input: Pick<ConvertInput, "description">): string =>
  input.description !== undefined ? input.description.trim() : variantDescriptionOf(source.rendition.description, source.rendition.time);

/**
 * The edits of the conversion, in the order the save runs them: the row's words version when it
 * named none; the new variant and the passage it changes; the tick; the citations, notes and
 * mentions moved to the variant; then the rendition's delete. Call `convertProblems` first.
 */
export function convertEdits(source: ConvertSource, input: ConvertInput): Edit[] {
  const target = targetVersion(source);
  if (target === null) throw new Error("convertEdits: no words version; call convertProblems first.");
  const { rendition, row } = source;
  const edits: Edit[] = [];
  if (row.wordsVersion === null) edits.push({ op: "update", type: "Segment", id: row.id, rev: row.rev, fields: { wordsVersionId: target.id } });
  const variant: number | { ref: string } = source.existing ? source.existing.id : { ref: NEW_VARIANT_REF };
  if (!source.existing) {
    const description = convertDescription(source, input);
    edits.push({
      op: "create",
      type: "Variant",
      ref: NEW_VARIANT_REF,
      fields: {
        versionId: target.id,
        name: (input.name ?? "").trim(),
        description: description === "" ? null : description,
        firstKnownFromId: rendition.firstKnownFromId,
        firstKnownFromBandId: rendition.firstKnownFromBandId,
        originId: rendition.originId,
        originCertainty: rendition.originCertainty,
        ...panelValues(rendition),
      },
    });
    if (rendition.passageId !== null) {
      const change = rendition.change ?? "CHANGED";
      edits.push({ op: "create", type: "VariantPassage", fields: { variantId: variant, passageId: rendition.passageId, change, wording: change === "LEFT_OUT" ? null : rendition.wording } });
    }
  }
  if (!(source.existing && row.ticks.includes(source.existing.id))) edits.push({ op: "create", type: "SegmentVariant", fields: { segmentId: row.id, variantId: variant } });
  for (const citation of source.citations) {
    edits.push({ op: "update", type: "Citation", id: citation.id, rev: citation.rev, fields: { entityId: variant, aspect: variantAspectOf(citation.aspect) } });
  }
  // A note attachment has no version number: a new one on the variant, then the old one goes. A note the variant carries already only lets go of the rendition.
  const carried = new Set(source.existing?.noteIds ?? []);
  for (const attachment of source.attachments) {
    if (!carried.has(attachment.noteId)) edits.push({ op: "create", type: "NoteAttachment", fields: { noteId: attachment.noteId, entityId: variant } });
    edits.push({ op: "delete", type: "NoteAttachment", id: attachment.id });
  }
  for (const reference of source.references) {
    const fields = { ...(reference.fromId === rendition.id ? { fromId: variant } : {}), ...(reference.toId === rendition.id ? { toId: variant } : {}) };
    edits.push({ op: "update", type: "Reference", id: reference.id, rev: reference.rev, fields });
  }
  edits.push({ op: "delete", type: "Rendition", id: rendition.id, rev: rendition.rev });
  return edits;
}

/**
 * The existing variants a rendition may use instead of a new one ("Use variant … instead"): the
 * variants of the row's words version that change the rendition's passage. A rendition with no
 * passage may use any variant of the version. In the order given.
 */
export function variantsForRendition<V extends { passageIds: readonly number[] }>(passageId: number | null, variants: readonly V[]): V[] {
  return passageId === null ? [...variants] : variants.filter((variant) => variant.passageIds.includes(passageId));
}
