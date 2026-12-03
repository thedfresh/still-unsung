/**
 * The place line of a show (architecture 2.5, items 81 and 136): the name the show used, then the
 * places above it, nearest first. Pure: no database.
 */

/** One part of a place line. A part links to its page when it has a slug. */
export interface PlaceLinePart {
  name: string;
  slug: string | null;
}

/** A public place above the show's place, with its kind ("city", "region", "country" …). */
export interface ChainPlace extends PlaceLinePart {
  kind: string | null;
}

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** True when the words of `part` appear, whole and in order, in `text`: "Oswego" is in "SUNY Oswego", "NY" is not in "Sunny Hall". */
function contains(text: string, part: string): boolean {
  const have = wordsOf(text);
  const want = wordsOf(part);
  if (want.length === 0) return false;
  return have.some((_, start) => want.every((word, i) => have[start + i] === word));
}

/**
 * The line "Lupo's Heartbreak Hotel, Providence, RI". The first part is the name the show used.
 * Then come the places above it, nearest first. A place is left out when its name is already in an
 * earlier part ("Oswego" after "SUNY Oswego"). The country is left out when a region is in the line.
 * A show with no public name has no line, so nothing of a private place shows.
 */
export function placeLine(used: string | null, usedSlug: string | null, chain: readonly ChainPlace[]): PlaceLinePart[] {
  if (used === null) return [];
  const hasRegion = chain.some((place) => place.kind === "region");
  const parts: PlaceLinePart[] = [{ name: used, slug: usedSlug }];
  for (const place of chain) {
    if (hasRegion && place.kind === "country") continue;
    if (parts.some((part) => contains(part.name, place.name))) continue;
    parts.push({ name: place.name, slug: place.slug });
  }
  return parts;
}
