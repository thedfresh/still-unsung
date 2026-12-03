/**
 * The key of Robert Hunter's `people` row. The import makes the row with this key, and the counting
 * rules find him by it (a show, set or segment he missed does not count, data-model items 125 and
 * 127). Never match him by name or by ID.
 */
export const HUNTER_KEY = "robert-hunter";

/** True when a person's key is Hunter's. */
export function isHunterKey(key: string): boolean {
  return key === HUNTER_KEY;
}
