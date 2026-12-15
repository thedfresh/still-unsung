/** Plain words for the public show page. Pure functions: no database, no React. */
import type { PublicCertainty, PublicShow } from "@/lib/data/public/show-types";
import { countSongs, type SongCount } from "@/lib/data/setlist/numbers";
import { publicCertaintyNote, publicCertaintyWords, publicDate } from "./dates";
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

/** The lead of the Performance notes' line of songs Hunter sat out, before their titles (item 153). */
export const HUNTER_SAT_OUT_LEAD = "Hunter did not perform on:";

/**
 * The show type, said only when the show is not the usual one, a public performance (item 133).
 * The name is compared without regard to case: the list holds "Public performance", and the
 * import stored "Public Performance" on ordinary shows.
 */
export function showTypeNote(typeName: string): string | null {
  return isUsualShowType(typeName) ? null : typeName;
}

/** True for the usual show type, a public performance: a new show from the admin show list takes it (HSA-347). */
export function isUsualShowType(typeName: string): boolean {
  return typeName.trim().toLowerCase() === "public performance";
}

/** Hunter's part, said only when it is not confirmed (item 65): "Hunter's part: possible". */
export function hunterPartNote(certainty: PublicCertainty): string | null {
  const words = publicCertaintyWords(certainty);
  return words ? `Hunter's part: ${words}` : null;
}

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

/**
 * The event and the bill on one line: "Test Fest 1990 (festival) · Bill: Act (opener), Other
 * (co-bill, possible)". Null when the show has neither.
 */
export function showBillLine(show: Pick<PublicShow, "event" | "bill">): string | null {
  const parts: string[] = [];
  if (show.event) parts.push(`${show.event.label}${show.event.kind ? ` (${show.event.kind})` : ""}`);
  if (show.bill.length > 0) {
    const acts = show.bill.map((entry) => `${entry.name} (${entry.role}${publicCertaintyNote(entry.certainty).replace(/^ \((.*)\)$/, ", $1")})`);
    parts.push(`Bill: ${acts.join(", ")}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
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
  const when = publicDate(show.date);
  const line = placeLineText(show.placeLine);
  const where = line ? ` at ${line}` : "";
  const first = `The archive records a show by ${performer}${where}${show.date.dateYear === null ? "" : ` on ${when.text}`}`;
  const count = countWords(countSongs(show.sets));
  const setlist = show.sets.length === 0 ? `${first}. The archive holds no setlist for it yet.` : count ? `${first}: ${count}.` : `${first}.`;
  const n = show.recordings.length;
  return n > 0 ? `${setlist} The archive lists ${n} ${n === 1 ? "recording" : "recordings"} of it.` : setlist;
}

/**
 * The count in a table cell, by the counting rules: "12", "12 + 1 fragment", "3 fragments". A
 * dash when the setlist has no song and no fragment.
 */
export function songCountCell(count: SongCount): string {
  const fragments = count.fragments.length;
  const extra = fragments === 0 ? "" : `${fragments} ${fragments === 1 ? "fragment" : "fragments"}`;
  if (count.songs === 0) return extra || "—";
  return extra ? `${count.songs} + ${extra}` : String(count.songs);
}

/** The count as a sentence for a card: "3 songs and a fragment of Test Song." Null when there is nothing to count. */
export function countSentence(count: SongCount): string | null {
  const words = countWords(count);
  return words ? `${words.charAt(0).toUpperCase()}${words.slice(1)}.` : null;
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
