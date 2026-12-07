/**
 * The key of Robert Hunter's `people` row. The import makes the row with this key, and the counting
 * rules find him by it (a show, set or segment he missed does not count, data-model items 125 and
 * 127). Never match him by name or by ID.
 */
export const HUNTER_KEY = "robert-hunter";

/**
 * Why Robert Hunter's person record is never deleted (HSA-402). The save refuses it on every
 * path, with its parts or without, and the person editor's delete review says the same words.
 */
export const HUNTER_DELETE_WORDS = "Robert Hunter's person record cannot be deleted. The counting rules and the import find him by his key.";

/** True when a person's key is Hunter's. */
export function isHunterKey(key: string): boolean {
  return key === HUNTER_KEY;
}
