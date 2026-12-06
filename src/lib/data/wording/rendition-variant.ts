/**
 * How turning a rendition into a variant reads (HSA-374; lyrics design review, question 4): the
 * lyric page's form and the MCP `preview_action` `rendition_to_variant` say the same words, and
 * the builder refuses in them. Pure: no database, no React.
 */

import { variantRecordName } from "./passages";

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

/** Which time, as words in a sentence: "first" to "tenth", then "11th". */
function ordinalWords(time: number): string {
  const word = ORDINALS[time - 1];
  if (word) return word;
  const teen = time % 100 >= 11 && time % 100 <= 13;
  return `${time}${teen ? "th" : (["th", "st", "nd", "rd"][time % 10] ?? "th")}`;
}

/** What a variant's description says when the rendition named which time: "(the second time only)". */
export const whichTimeOnlyWords = (time: number): string => `(the ${ordinalWords(time)} time only)`;

/**
 * A variant's description from a rendition's: with the rendition's "which time" added, because a
 * variant changes the whole passage. A description that already says it is kept as it is.
 */
export function variantDescriptionOf(description: string, time: number | null): string {
  const text = description.trim();
  if (time === null) return text;
  const only = whichTimeOnlyWords(time);
  if (text.endsWith(only)) return text;
  return text === "" ? only : `${text} ${only}`;
}

/** The line the form shows when the rendition named which time. */
export const WHOLE_PASSAGE_WORDS = "A variant changes the whole passage, every time it is sung. The description says which time he changed.";

/** The line the form shows when the row names no words version: the choice sets the row's too. */
export const ROW_NEEDS_VERSION_WORDS = "The row names no words version. The one you choose becomes the row's words version too.";

/** What the save does, for the form: a new variant, or an existing one. */
export function convertWords(variantName: string | null): string {
  const tick = variantName === null ? "makes the variant" : `ticks ${variantRecordName(variantName)}`;
  return `The save ${tick} on this row and removes the rendition. Its citations, notes and mentions move to the variant. One Undo brings the rendition back.`;
}

/** The choice of an existing variant that changes the same passage: `Use variant "Test change" instead`. */
export const variantInsteadWords =(name: string): string => `Use variant "${name}" instead`;

/** Every refusal of the conversion, in words. */
export const renditionVariantRefusal = {
  notFound: (renditionId: number): string => `Rendition ${renditionId} does not exist.`,
  noName: (): string => "Give the variant a name.",
  nameAndExisting: (): string => "Give a name for a new variant, or the existing variant to use instead, not both.",
  noVersion: (): string => "The row names no words version. Choose the words version of the variant: it becomes the row's words version too.",
  otherVersion: (rowVersion: string): string => `The row's words version is "${rowVersion}". A variant of the row belongs to that version.`,
  notWords: (version: string): string => `"${version}" is a tune version. A variant belongs to a words version.`,
  otherWork: (version: string): string => `"${version}" is a version of another work than the row's.`,
  noWork: (): string => "The row names no work, so it has no words version to make a variant of.",
  unknownVersion: (versionId: number): string => `Version ${versionId} does not exist.`,
  unknownVariant: (variantId: number): string => `Variant ${variantId} does not exist.`,
  variantOfOtherVersion: (name: string, version: string): string => `${variantRecordName(name)} is not a variant of "${version}", the row's words version.`,
};
