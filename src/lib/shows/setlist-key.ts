/**
 * The key of a setlist (HSA-638): the styles that mean the same on every show, and which of them a
 * show or a list of cards uses. Pure: no database, no React. A style is in the key; a fact about
 * one song is a numbered note (`setlist-line.ts`).
 */
import type { SetlistSet } from "@/lib/shows/setlist";
import type { LineTitle } from "@/lib/shows/setlist-line";

/** The styles in the order of the key. */
export const KEY_STYLES = ["otherSinger", "fromMemory", "tapeCut", "partial"] as const;
export type KeyStyle = (typeof KEY_STYLES)[number];

/** The styles one title shows. A song Hunter sat out is grey, over the singer's colour. */
function titleStyles(title: LineTitle, satOut: boolean): KeyStyle[] {
  const out: KeyStyle[] = [];
  if (title.singers.byOther && !title.satOut && !satOut) out.push("otherSinger");
  if (title.fromMemory) out.push("fromMemory");
  if (title.partial) out.push("partial");
  return out;
}

/** The styles that these sets use, in the key's order. Empty when they use none: then there is no key. */
export function keyStylesOf(sets: readonly SetlistSet[]): KeyStyle[] {
  const used = new Set<KeyStyle>();
  for (const set of sets) {
    for (const entry of set.line) {
      if (entry.cutBefore || entry.cutAfter) used.add("tapeCut");
      for (const title of entry.titles) for (const style of titleStyles(title, entry.satOut)) used.add(style);
    }
    if (used.size === KEY_STYLES.length) break;
  }
  return KEY_STYLES.filter((style) => used.has(style));
}
