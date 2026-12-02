/**
 * Plain words for the public song pages (HSA-252). Pure functions: no database, no React. Every
 * sentence is built from the data, never by a model (SEO rules).
 */
import type { PublicCredit, PublicPerformance, PublicPerformances, PublicShowLabel, PublicWorkPage } from "@/lib/data/public/work-types";
import { certaintyNote } from "@/lib/shows/review-words";
import { placeText, publicDate, timeLabelText } from "@/lib/shows/public-words";

/** A show in a line: "November 14, 1980 (Early), Test Radio (probable)". */
export function showLabelText(show: PublicShowLabel): string {
  const place = placeText(show.placeName, show.placeCertainty);
  const date = `${publicDate(show.date).text}${timeLabelText(show.timeLabel)}`;
  return place ? `${date}, ${place}` : date;
}

/** "a, b and c". */
export function joinWords(parts: string[]): string {
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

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

/** The gap before a row of the song page in words. A fragment or quote has no gap. */
export function gapText(row: Pick<PublicPerformance, "kind" | "gap" | "debut">): string {
  if (row.kind === "fragment") return "Fragment or tease: not counted, no gap";
  if (row.kind === "quote") return "Quoted in another song: not counted, no gap";
  if (row.debut || row.gap === null) return "Debut: first time in the archive";
  if (row.gap === 0) return "Gap: none (also played at the show before)";
  return `Gap: ${row.gap} ${row.gap === 1 ? "show" : "shows"}`;
}

/**
 * The debut line, with the "first heard" note when a fragment or quote came first: "Debut: August
 * 3, 2002. First heard: September 22, 1978, as a fragment or quote."
 */
export function debutText(plays: Pick<PublicPerformances, "first" | "firstHeard">): string | null {
  if (!plays.first && !plays.firstHeard) return null;
  const debut = plays.first ? `Debut: ${showLabelText(plays.first)}.` : "No counted play yet.";
  return plays.firstHeard ? `${debut} First heard: ${showLabelText(plays.firstHeard)}, as a fragment, tease or quote.` : debut;
}

/** "Played at 42 shows" for a row of the song list; "Never played" for none. */
export function playsText(plays: number): string {
  if (plays === 0) return "Never played";
  return `Played at ${plays} ${plays === 1 ? "show" : "shows"}`;
}
