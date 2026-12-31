/** Plain words for the public show page. Pure functions: no database, no React. */
import type { PublicCertainty, PublicShow } from "@/lib/data/public/show-types";
import { countSongs, type SongCount } from "@/lib/data/setlist/numbers";
import { dateInSentence, publicCertaintyNote, publicCertaintyWords } from "./dates";
import { placeLineText } from "./places";
import { setNumberOf } from "@/lib/data/rules/set-numbers";

/**
 * The mark beside a show that does not count (item 149): search lists these shows, so a reader
 * sees why a show is not in the lists and counts. Null when the show has no such reason.
 */
export function showNotice(show: { status: string; hunterAbsent: boolean }): string | null {
  if (show.status === "CANCELED") return "Canceled";
  if (show.status === "SPURIOUS") return "Spurious: this show did not take place as listed";
  return show.hunterAbsent ? "Hunter did not perform at this show" : null;
}

/** The line for a show that Hunter sat out (items 125, 127); null when he did not. */
export function hunterAbsentNote(hunterAbsent: boolean): string | null {
  return hunterAbsent ? showNotice({ status: "", hunterAbsent }) : null;
}

/** The footnote of a song Hunter sat out inside a set he played (item 153). */
export const HUNTER_SAT_OUT_NOTE = "Hunter did not perform on this song.";
/** The same footnote when his absence is only probable: the one place a public page says "probably". */
export const HUNTER_PROBABLY_SAT_OUT_NOTE = "Hunter probably did not perform on this song.";

/** The footnote of a song Hunter sat out, by how sure it is. */
export function satOutNote(probably: boolean | undefined): string {
  return probably ? HUNTER_PROBABLY_SAT_OUT_NOTE : HUNTER_SAT_OUT_NOTE;
}

/**
 * What a set with no songs says. A set Hunter sat out is not an unknown setlist: its songs are
 * left out because he did not play them (item 125).
 */
export function emptySetWords(hunterSatOut: boolean): string {
  return hunterSatOut ? "Hunter did not perform in this set." : "No songs are known for this set.";
}

/** The lead of the Performance notes' line of songs Hunter sat out, before their titles (item 153). */
export const HUNTER_SAT_OUT_LEAD = "Hunter did not perform on:";
/** The same lead for the songs he probably sat out. */
export const HUNTER_PROBABLY_SAT_OUT_LEAD = "Hunter probably did not perform on:";

/**
 * The show type, said only when the show is not the usual one, a public performance (item 133).
 * The name is compared without regard to case: the list holds "Public performance", and the
 * import stored "Public Performance" on ordinary shows.
 */
export function showTypeNote(typeName: string): string | null {
  return isUsualShowType(typeName) ? null : typeName;
}

/** The show type after the band on a show card, in sentence case (HSA-585): "Studio session", "Interview". */
export function cardKindWords(typeName: string): string {
  const lower = typeName.trim().toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** The name of a show card's headphones mark: the show has a public recording (HSA-585). */
export const HAS_RECORDING = "Has a recording";

/** The name of the list of dates' setlist mark: the show has a known setlist (HSA-675). */
export const HAS_SETLIST = "Has a setlist";

/** The key above a list of dates (HSA-675; drawing `Comfort`): what its two marks mean. */
export const DATE_LIST_KEY = { setlist: "setlist", recording: "recording", gap: "Gap" } as const;

/** A show with no public place, in a list of shows (plan log, 2026-12-23: one show line for every list view). */
export const NO_PLACE_WORDS = "Place not known";

/** The band of a venue's row of dates when the show has no public band (HSA-676). */
export const NO_BAND_WORDS = "Band not known";

/** What a row of the show list says on the right when its show has no setlist (HSA-671; drawings `Parts`, `Year1976`). */
export const ROW_NO_SETLIST = "No setlist known";

/**
 * What a row of several shows with no setlist says on the right (HSA-671): "3 shows, no setlist
 * known". One show left in the row, under a filter, says what a show's own row says.
 */
export function rolledNoSetlistWords(count: number): string {
  return count === 1 ? ROW_NO_SETLIST : `${count} shows, no setlist known`;
}

/**
 * The end of the date range of a row of four or more shows (HSA-671), after "to": the last date
 * without the year it shares with the row's first date ("1976-04-02 to 04-17"). It reads against
 * the row's first show, so it stays true when a filter hides the first shows of the row.
 */
export function rollEndText(first: string, last: string): string {
  const year = /^\d{4}-/.exec(first)?.[0];
  return year && last.startsWith(year) ? last.slice(year.length) : last;
}

/** True for the usual show type, a public performance: a new show from the admin show list takes it (HSA-347). */
export function isUsualShowType(typeName: string): boolean {
  return typeName.trim().toLowerCase() === "public performance";
}

/** A show type the show list's Include switches read (HSA-584): a studio session, an interview, or any other type. */
export type ShowTypeKind = "studio" | "interview" | "other";

/**
 * Which Include switch of the show list a show type answers to. The name is compared without
 * regard to case, as in `isUsualShowType`: the list holds "Studio session", the import stored
 * "Studio Session".
 */
export function showTypeKind(typeName: string): ShowTypeKind {
  const name = typeName.trim().toLowerCase();
  if (name === "studio session") return "studio";
  return name === "interview" ? "interview" : "other";
}

/** A doubt that Hunter performed, as a sentence; null when there is none to say (item 65). */
export function hunterPartNote(certainty: PublicCertainty): string | null {
  if (!publicCertaintyWords(certainty)) return null;
  return certainty === "UNKNOWN" ? "It is not known whether Hunter performed at this show" : "It is not certain that Hunter performed at this show";
}

/** What a show card says when the show has no setlist (HSA-554). */
export const NO_SETLIST = "No documented setlist";

/** The words of the small pill on a card whose setlist is incomplete; the reasons are its hover and screen-reader text. */
export const INCOMPLETE_PILL = "Incomplete";

/** Why a set's setlist is incomplete (item 97): "Setlist incomplete: inferred from the tape". */
export function incompleteNote(reason: string | null): string | null {
  return reason ? `Setlist incomplete: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}` : null;
}

/**
 * The bill line of one show (`showBillOf`, bills module): "Opened for A", "With A and B", or
 * "Opened for A; with B". Null when no other act shares the bill.
 */
export function showBillText(bill: { openedFor: readonly string[]; with: readonly string[] } | null): string | null {
  if (!bill) return null;
  const parts: string[] = [];
  if (bill.openedFor.length > 0) parts.push(`Opened for ${joinWords([...bill.openedFor])}`);
  if (bill.with.length > 0) parts.push(`${parts.length > 0 ? "with" : "With"} ${joinWords([...bill.with])}`);
  return parts.length > 0 ? parts.join("; ") : null;
}

/**
 * The first line of a show's list card in the admin (HSA-533): the band, then the bill, "Comfort ·
 * opened for Big Band". The bill alone keeps its capital; "Show" when neither is known.
 */
export function showCardKind(band: string | null, bill: { openedFor: readonly string[]; with: readonly string[] } | null): string {
  const text = showBillText(bill);
  if (!band) return text ?? "Show";
  return text ? `${band} · ${text.charAt(0).toLowerCase()}${text.slice(1)}` : band;
}

/**
 * A set type in the admin's set line and its choices (HSA-553): the plain type "Set", a show's one
 * main set (item 97), reads "Main set", so the line reads "Set 1 · Main set". Other types as named.
 */
export function setTypeWords(label: string): string {
  return setNumberOf(label)?.plain ? "Main set" : label;
}

/**
 * The facts under a show's heading (round 3 pills): each set's "Setlist incomplete" reason, once
 * each. No song count (user, 2026-12-06, HSA-413). Never a "Complete setlist" claim: the data
 * holds only the incomplete reason (user, 2026-12-05).
 */
export function showFacts(show: Pick<PublicShow, "sets">): string[] {
  const facts = show.sets.map((set) => incompleteNote(set.incompleteReason));
  return [...new Set(facts.filter((fact): fact is string => Boolean(fact)))];
}

/** The bill of a show: "Bill: Act (opener), Other (co-bill, possible)". Null when no other act is on it. */
export function showBillWords(show: Pick<PublicShow, "bill">): string | null {
  if (show.bill.length === 0) return null;
  const acts = show.bill.map((entry) => `${entry.name} (${entry.role}${publicCertaintyNote(entry.certainty).replace(/^ \((.*)\)$/, ", $1")})`);
  return `Bill: ${acts.join(", ")}`;
}

/** The place and its certainty: "Fillmore West (possible)". */
export function placeText(name: string | null, certainty: PublicCertainty): string | null {
  return name ? `${name}${publicCertaintyNote(certainty)}` : null;
}

/**
 * The summary paragraph at the top of the page: one or two plain sentences, built from the data,
 * never by a model. It says "in this archive", a true and bounded claim (SEO rules, section 7).
 */
export function showSummary(show: PublicShow): string {
  const performer = show.band?.name ?? "Robert Hunter";
  const line = placeLineText(show.placeLine);
  const where = line ? ` at ${line}` : "";
  // The label (Early, Late) tells two shows of one day apart (item 225).
  const label = show.timeParts.label ? ` (${show.timeParts.label})` : "";
  const first = `The archive records a show by ${performer}${where}${show.date.dateYear === null ? "" : ` ${dateInSentence(show.date)}${label}`}`;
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
 * The count in words, by the counting rules: "23 songs and a fragment of Test Song". More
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
