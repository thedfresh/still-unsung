/** Plain words for the public show page. Pure functions: no database, no React. */
import type { PublicCertainty, PublicShow } from "@/lib/data/public/show-types";
import { countSongs, type SongCount } from "@/lib/data/setlist/numbers";
import { certaintyNote, publicDate } from "./dates";
import { placeLineText } from "./places";

/**
 * The mark beside a show that does not count (item 149): search lists these shows, so a reader
 * sees why a show is not in the lists and counts. Null when the show has no such reason.
 */
export function showNotice(show: { status: string; hunterAbsent: boolean }): string | null {
  if (show.status === "CANCELED") return "Canceled";
  if (show.status === "SPURIOUS") return "Spurious: this show did not take place as listed";
  return show.hunterAbsent ? "Hunter did not perform at this show" : null;
}

/** The place and its certainty: "Fillmore West (probable)". */
export function placeText(name: string | null, certainty: PublicCertainty): string | null {
  return name ? `${name}${certaintyNote(certainty)}` : null;
}

/**
 * The summary paragraph at the top of the page: one or two plain sentences, built from the data,
 * never by a model. It says "in this archive", a true and bounded claim (SEO rules, section 7).
 */
export function showSummary(show: PublicShow): string {
  const performer = show.band?.name ?? "Robert Hunter";
  const when = publicDate(show.date);
  const line = placeLineText(show.placeLine);
  const where = line ? ` at ${line}` : "";
  const first = `The archive records a show by ${performer}${where}${show.date.dateYear === null ? "" : ` on ${when.text}`}`;
  const count = countWords(countSongs(show.sets));
  const setlist = show.sets.length === 0 ? `${first}. The archive holds no setlist for it yet.` : count ? `${first}: ${count}.` : `${first}.`;
  const n = show.recordings.length;
  return n > 0 ? `${setlist} The archive lists ${n} ${n === 1 ? "recording" : "recordings"} of it.` : setlist;
}

/** "a, b and c". */
export function joinWords(parts: string[]): string {
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/**
 * The count in words, by the counting rules: "23 songs and a fragment of Heart Of Glass". More
 * than three fragments are given as a number. Empty when the setlist has no song and no fragment.
 */
export function countWords(count: SongCount): string {
  const parts: string[] = [];
  if (count.songs > 0) parts.push(`${count.songs} ${count.songs === 1 ? "song" : "songs"}`);
  if (count.fragments.length > 3) {
    parts.push(`${count.fragments.length} fragments`);
  } else {
    for (const fragment of count.fragments) {
      parts.push(fragment.aborted ? `an aborted ${fragment.title ?? "song"}` : `a fragment of ${fragment.title ?? "a song"}`);
    }
  }
  return joinWords(parts);
}
