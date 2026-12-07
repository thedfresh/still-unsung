/**
 * The lines under a song row of the Complete view: version, variants, the passages sung, lyric
 * variations, references, motifs and vocals. Pure functions: no database, no React. Split from
 * `details.ts` (HSA-384) to keep each file under 300 lines.
 */
import type { PublicReference, PublicPortionEntry, PublicRendition, PublicSegmentDetails } from "@/lib/data/public/show-types";
import { publicCertaintyNote, isRefrain, passageWords, vocalScopeWords } from "@/lib/data/wording";
import { isSongLead } from "@/lib/membership/singers";

/** One labelled line under a row: "Sung: verse 1, chorus". */
export interface DetailLine {
  label: string;
  items: string[];
}

export const EMPTY: PublicSegmentDetails = {
  segmentId: 0,
  wordsAsHeard: null,
  wordsVersion: null,
  tuneVersion: null,
  variants: [],
  portion: [],
  renditions: [],
  motifs: [],
  references: [],
  vocals: [],
};

const CHANGE_WORDS = { ADDED: "added", CHANGED: "changed", LEFT_OUT: "left out" } as const;

/**
 * The passages sung, in order, each by its opening words. A passage a rendition adds or changes
 * is marked; a verse sung again is marked "repeated" (a chorus or refrain repeats by design); a
 * passage left out follows the ones sung.
 */
export function passagesSung(portion: PublicPortionEntry[], renditions: PublicRendition[]): string[] {
  const marks = new Map<number, string>();
  const leftOut: string[] = [];
  for (const r of renditions) {
    if (!r.change) continue;
    const entry = r.portionEntryId ?? (r.passage ? portion.find((p) => p.passage.id === r.passage?.id)?.id : undefined);
    if (r.change === "LEFT_OUT" && (entry === undefined || r.portionEntryId === null)) {
      if (r.passage) leftOut.push(`${passageWords(r.passage)} (left out)`);
    } else if (entry !== undefined) {
      marks.set(entry, CHANGE_WORDS[r.change]);
    }
  }
  const seen = new Set<number>();
  const sung = portion.map((entry) => {
    const repeated = seen.has(entry.passage.id) && !isRefrain(entry.passage);
    seen.add(entry.passage.id);
    const mark = marks.get(entry.id) ?? (repeated ? "repeated" : null);
    return `${passageWords(entry.passage)}${mark ? ` (${mark})` : ""}`;
  });
  return [...sung, ...leftOut];
}

/** One lyric variation: the passage and public words are generated text; the description is the curator's. */
export interface LyricVariation {
  where: string | null;
  description: string | null;
  words: string | null;
}

/** Each rendition with a description or public words, by its passage. */
export function lyricVariationParts(renditions: PublicRendition[]): LyricVariation[] {
  return renditions.flatMap((r) => {
    if (!r.description && !r.words) return [];
    return [{ where: r.passage ? passageWords(r.passage) : null, description: r.description || null, words: r.words || null }];
  });
}

/** Lyric variations: each rendition with a description or public words, by its passage. */
export function lyricVariations(renditions: PublicRendition[]): string[] {
  return lyricVariationParts(renditions).map((v) => `${v.where ? `${v.where}: ` : ""}${[v.description, v.words && `“${v.words}”`].filter(Boolean).join(" ")}`);
}

/** A reference under a song: "quotes Not Fade Away (possible)". */
function lyricReference(ref: PublicReference): string {
  return `${ref.kind} ${ref.name}${publicCertaintyNote(ref.certainty)}`;
}


function vocalLines(d: PublicSegmentDetails): string[] {
  // A lead singer for the whole song is already a fact ("Sung by …"); the rest are extras: shared,
  // or of one part only, such as a lead on the bridge. The membership module decides which is which.
  return d.vocals
    .filter((v) => !isSongLead({ role: v.role, passageId: v.passage?.id ?? null, scopeNote: v.scopeNote }))
    .map((v) => {
      const scope = vocalScopeWords(v);
      return `${v.name ?? "a singer who is not named"}, ${v.role.toLowerCase()}${scope ? ` (${scope})` : ""}`;
    });
}

export function songLines(d: PublicSegmentDetails): DetailLine[] {
  const lines: DetailLine[] = [];
  const add = (label: string, items: string[]) => {
    if (items.length > 0) lines.push({ label, items });
  };
  add("Version", [d.wordsVersion && `words: ${d.wordsVersion}`, d.tuneVersion && `tune: ${d.tuneVersion}`].filter((x): x is string => Boolean(x)));
  add("Variant", d.variants.map((v) => (v.description ? `${v.name}: ${v.description}` : v.name)));
  add("Sung", passagesSung(d.portion, d.renditions));
  add("Lyric variations", lyricVariations(d.renditions));
  add("In the lyric", d.references.map(lyricReference));
  add("Motifs", d.motifs.map((m) => m.name));
  add("Vocals", vocalLines(d));
  return lines;
}
