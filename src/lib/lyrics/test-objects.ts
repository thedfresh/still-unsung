import { NEW_VERSION_FIELDS, type StoredVersion } from "./draft";

/**
 * Invented lyric page objects for the unit tests of the lyric page's draft (`*.test.ts` next to
 * this file). No database, and no page imports it.
 */

/** A stored words version with nothing known yet, and `patch` on top. */
export function storedVersion(id: number, name: string, patch: Partial<StoredVersion> = {}): StoredVersion {
  return { ...NEW_VERSION_FIELDS, id, rev: 1, name, basedOn: [], places: [], uses: { rows: 0, places: 0, variants: 0 }, carriedBy: [], variants: [], ...patch };
}
