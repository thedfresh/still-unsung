import { countNote } from "./record-groups";
import { versionOfWords } from "./passages";

/**
 * The words of the lyric page in the record shell (HSA-540): the list card's summary line, its
 * group titles, and the panel's context line. Pure: no database.
 */

/** The list card's line under the song's title: "2 versions of the words · 1 of the tune · 4 passages". */
export function lyricsCardSummary(counts: { words: number; tune: number; passages: number }): string {
  const parts = [
    counts.words > 0 ? `${countNote(counts.words, "version")} of the words` : null,
    counts.tune > 0 ? `${counts.words > 0 ? counts.tune : countNote(counts.tune, "version")} of the tune` : null,
    counts.passages > 0 ? countNote(counts.passages, "passage") : null,
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? "No versions yet" : parts.join(" · ");
}

/** The title of a group of versions in the list card: "Versions of the words". */
export const versionGroupTitle = (versionOf: "WORDS" | "TUNE"): string => `Versions of the ${versionOfWords(versionOf)}`;

/** The title of the list card's group of the song's passages. */
export const SONG_PASSAGES_TITLE = "Passages of the song";

/** The panel's context line over a version: "Version of the words". */
export const versionContextWords = (versionOf: "WORDS" | "TUNE"): string => `Version of the ${versionOfWords(versionOf)}`;

/** The first line of a place's words, for its row in the list card; "no words yet" when it has none. */
export function firstLineWords(wording: string): string {
  const line = wording.split("\n").find((one) => one.trim() !== "");
  return line ? line.trim() : "no words yet";
}
