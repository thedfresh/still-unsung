/**
 * Plain words for the public song pages (HSA-252). Pure functions: no database, no React. Every
 * sentence is built from the data, never by a model (SEO rules).
 */
import type { PublicCredit, PublicPerformances, PublicWorkPage } from "@/lib/data/public/work-types";
import { certaintyNote, publicDate } from "./dates";
import { joinWords } from "./shows";
import { ONLY_LABEL } from "./show-page";
import type { PlayMark } from "@/lib/counting";

/** One line of credits: a role and the people in it, "Words: Robert Hunter and Jane Doe (probable)". */
export interface CreditLine {
  role: string;
  names: string;
}

function linesOf(credits: PublicCredit[]): CreditLine[] {
  const roles = new Map<string, string[]>();
  for (const credit of credits) {
    const name = `${credit.name}${credit.partOnly ? " (for one part)" : ""}${credit.kind === "ATTRIBUTED" ? certaintyNote(credit.certainty) : ""}`;
    roles.set(credit.role, [...(roles.get(credit.role) ?? []), name]);
  }
  return [...roles].map(([role, names]) => ({ role: role.charAt(0).toUpperCase() + role.slice(1), names: joinWords(names) }));
}

const creditKey = (credit: PublicCredit) => `${credit.role}\u0000${credit.name}\u0000${credit.partOnly}`;

/**
 * The credits as the page shows them (item 67): the attributed credits, with "credited as …" where
 * the printed credit differs. With no attributed credit, the printed credit is the main one.
 */
export function creditView(credits: PublicCredit[]): { main: CreditLine[]; mainIsCredited: boolean; creditedAs: CreditLine[] } {
  const attributed = credits.filter((credit) => credit.kind === "ATTRIBUTED");
  const credited = credits.filter((credit) => credit.kind === "AS_CREDITED");
  if (attributed.length === 0) return { main: linesOf(credited), mainIsCredited: credited.length > 0, creditedAs: [] };
  const same =
    credited.length === 0 ||
    (credited.length === attributed.length && credited.every((one) => attributed.some((other) => creditKey(one) === creditKey(other))));
  return { main: linesOf(attributed), mainIsCredited: false, creditedAs: same ? [] : linesOf(credited) };
}

/** The people credited, once each, in order: for the summary and the structured data. */
export function creditedNames(credits: PublicCredit[]): string[] {
  const view = creditView(credits);
  const pool = credits.filter((credit) => credit.kind === (view.mainIsCredited ? "AS_CREDITED" : "ATTRIBUTED"));
  return [...new Set(pool.map((credit) => credit.name))];
}

/** "a song" or "an instrumental". */
function withArticle(kind: string): string {
  return `${/^[aeiou]/i.test(kind) ? "an" : "a"} ${kind}`;
}

/**
 * The summary paragraph at the top of the song page: what the work is, by whom, and how many
 * performances the archive records (SEO rules: "the summary says how many performances").
 */
export function songSummary(work: Pick<PublicWorkPage, "title" | "kind" | "credits" | "traditional">, plays: Pick<PublicPerformances, "total" | "first" | "last">): string {
  const names = creditedNames(work.credits);
  const by = work.traditional ? ", traditional" : names.length > 0 ? ` by ${joinWords(names)}` : "";
  const what = `“${work.title}” is ${withArticle(work.kind)}${by}.`;
  if (plays.total === 0 || !plays.first || !plays.last) return `${what} The archive records no performance of it yet.`;
  const first = publicDate(plays.first.date).text;
  if (plays.total === 1) return `${what} The archive records it at one show, on ${first}.`;
  return `${what} The archive records it at ${plays.total} shows, from ${first} to ${publicDate(plays.last.date).text}.`;
}

/** The gap before a performance in words. */
export function gapText(gap: number | null): string {
  if (gap === null) return "First time in the archive";
  if (gap === 0) return "Gap: none (also played at the show before)";
  return `Gap: ${gap} ${gap === 1 ? "show" : "shows"}`;
}

/**
 * The gap line of a row that has one (the Details view). An only play (the counting module's
 * `playMark`) says `ONLY_LABEL`. "First time" is keyed on the debut, not on a null gap: a null gap
 * that is not a debut says nothing. The other words are `gapText`'s.
 */
export function gapLine(stat: { gap: number | null; debut: boolean; mark: PlayMark }): string | null {
  if (stat.mark === "only") return ONLY_LABEL;
  if (stat.debut) return gapText(null);
  return stat.gap === null ? null : gapText(stat.gap);
}

/** "Played at 42 shows" for a row of the song list. */
export function playsText(plays: number): string {
  return `Played at ${plays} ${plays === 1 ? "show" : "shows"}`;
}

/** The facts of the play summary of a song page, as the counting module gives them. */
export interface PlaySummaryFacts {
  timesPlayed: number;
  segmentCount: number;
  heardCount: number;
  /** The debut and the last play, as dates in words. */
  debut: string | null;
  last: string | null;
  /** The first time it was heard or played: its date in words, and how (a heard word, or "played"). */
  firstHeard: { date: string; how: string } | null;
}

const times = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The lines under the song page's summary (P8): the layers in one line ("at 84 shows, in 102
 * segments, and once more as a fragment"), the debut and last play, and "first heard as a
 * fragment, 1978-09-22" when the song was heard before it was played. Pure.
 */
export function playSummaryLines(facts: PlaySummaryFacts): string[] {
  if (facts.timesPlayed === 0 || facts.debut === null) {
    return facts.firstHeard ? [`Never played whole. First heard as ${aHeard(facts.firstHeard.how)}, ${facts.firstHeard.date}.`] : [];
  }
  const layers = [`at ${times(facts.timesPlayed, "show", "shows")}`];
  if (facts.segmentCount > facts.timesPlayed) layers.push(`in ${times(facts.segmentCount, "segment", "segments")}`);
  const heard = facts.heardCount > 0 ? `, and ${facts.heardCount === 1 ? "once" : `${facts.heardCount} times`} more heard only (a fragment, quote, tease or soundcheck)` : "";
  const dates = facts.timesPlayed === 1 ? `${ONLY_LABEL}: ${facts.debut}.` : `Debut: ${facts.debut}. Last played: ${facts.last}.`;
  const lines = [`Played ${layers.join(", ")}${heard}.`, dates];
  if (facts.firstHeard && facts.firstHeard.how !== "played") lines.push(`First heard as ${aHeard(facts.firstHeard.how)}, ${facts.firstHeard.date}.`);
  return lines;
}

/** "a fragment", "an aborted start". */
function aHeard(word: string): string {
  return `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;
}
