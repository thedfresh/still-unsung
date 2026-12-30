/**
 * Plain words for the public song pages (HSA-252). Pure functions: no database, no React. Every
 * sentence is built from the data, never by a model (SEO rules).
 */
import type { PublicCredit, PublicPerformances, PublicWorkPage } from "@/lib/data/public/work-types";
import { dateInSentence, publicCertaintyNote, publicDate } from "./dates";
import { joinWords } from "./shows";
import { FINAL_LABEL, FIRST_LABEL, ONLY_LABEL } from "./show-page";
import type { PlayMark } from "@/lib/counting";

/** One line of credits: a role and the people in it, "Words: Robert Hunter and Jane Doe (possible)". */
export interface CreditLine {
  role: string;
  names: string;
}

/** The one label for the words and the music when the same people have both credits (user, 2026-12-23). */
const WORDS_AND_MUSIC = "Words and Music";

const sameNames = (a: string[], b: string[]) => a.length === b.length && a.every((name) => b.includes(name));

/** One line a role, in the order of the credits; the words and the music share a line when their names, doubts included, are the same. */
function linesOf(credits: PublicCredit[]): CreditLine[] {
  const roles = new Map<string, string[]>();
  for (const credit of credits) {
    const name = `${credit.name}${credit.partOnly ? " (for one part)" : ""}${credit.kind === "ATTRIBUTED" ? publicCertaintyNote(credit.certainty) : ""}`;
    roles.set(credit.role, [...(roles.get(credit.role) ?? []), name]);
  }
  const [words, music] = [roles.get("words"), roles.get("music")];
  const joined = words !== undefined && music !== undefined && sameNames(words, music);
  if (joined) roles.delete("music");
  return [...roles].map(([role, names]) => ({
    role: joined && role === "words" ? WORDS_AND_MUSIC : role.charAt(0).toUpperCase() + role.slice(1),
    names: joinWords(names),
  }));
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
 * The first sentence of the song page's summary: what the work is, and by whom. The page's
 * metadata uses it alone as the description: it needs no read of the performances.
 */
export function songLead(work: Pick<PublicWorkPage, "title" | "kind" | "credits" | "traditional">): string {
  const names = creditedNames(work.credits);
  const by = work.traditional ? ", traditional" : names.length > 0 ? ` by ${joinWords(names)}` : "";
  return `“${work.title}” is ${withArticle(work.kind)}${by}.`;
}

/**
 * The song page's description for search engines (the page itself has no such paragraph; the
 * tiles show the facts): who wrote it, then how many setlists hold it and its first and last dates.
 */
export function songDescription(work: Pick<PublicWorkPage, "title" | "kind" | "credits" | "traditional">, plays: Pick<PublicPerformances, "total" | "first" | "last">): string {
  const lead = songLead(work);
  if (plays.total === 0 || !plays.first || !plays.last) return lead;
  if (plays.total === 1) return `${lead} The archive documents it in one setlist, ${dateInSentence(plays.first.date)}.`;
  return `${lead} The archive documents it in ${plays.total} setlists, from ${publicDate(plays.first.date).text} to ${publicDate(plays.last.date).text}.`;
}

/**
 * The summary paragraph of the song's Markdown copy: how many shows the archive records for the
 * song (SEO rules: "the summary says how many performances"). It has no "is a song by" sentence,
 * as the show page has none: the credits line says who wrote the song.
 */
export function songSummary(work: Pick<PublicWorkPage, "title">, plays: Pick<PublicPerformances, "total" | "first" | "last">): string {
  const title = `“${work.title}”`;
  if (plays.total === 0 || !plays.first || !plays.last) return `The archive documents no performance of ${title} yet.`;
  if (plays.total === 1) return `The archive documents ${title} in one setlist, ${dateInSentence(plays.first.date)}.`;
  return `The archive documents ${title} in ${plays.total} setlists, from ${publicDate(plays.first.date).text} to ${publicDate(plays.last.date).text}.`;
}

/** The gap before a performance as a table cell: the number alone, because the column heading says "Gap". */
export function gapText(gap: number | null): string {
  if (gap === null) return FIRST_LABEL;
  return String(gap);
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

/** The labels of the song page's four fact tiles. A song played once has one "only" tile in place of first and last. */
export const SONG_FACT_LABELS = {
  played: "Documented performances",
  first: FIRST_LABEL,
  last: FINAL_LABEL,
  only: ONLY_LABEL,
  gap: "Longest gap",
  /** The note after the longest gap, between the plays that start and end it: "between 1979-05-01 and 1980-02-26". */
  gapBetween: "between",
} as const;

/** The headings of the song page's performance table, by column key. */
export const PERFORMANCE_COLUMNS = {
  date: "Date",
  band: "Band",
  venue: "Venue",
  set: "Set",
  before: "Previous song",
  after: "Next song",
  gap: "Gap",
} as const;

/** The heading of the song page's list of every instance, and the table's caption. */
export const PERFORMANCES_TITLE = "Performances";

/** The short line beside that heading, only when the table has its Gap column: what the gap counts. */
export const GAP_NOTE = "Gap: shows with a documented setlist since the last time";

/** The empty line of the song page's performances, in the plain form of the other record pages. */
export const NO_PERFORMANCE_LINE = "No performance is listed yet.";

/**
 * The key facts of a song page with six or more rows (HSA-664): bare figures with short labels,
 * as in the drawings. The longest gap keeps its unit ("14 shows") and names its years.
 */
export const SONG_KEY_FACTS = {
  played: "Documented performances",
  first: "First",
  last: "Last",
  only: "Only",
  gap: "Longest gap",
} as const;

/** The label of the longest gap: "Longest gap, 1976 to 1978"; one year when both shows are in it; the label alone with no year. */
export function longestGapLabel(fromYear: number | null, toYear: number | null): string {
  if (fromYear === null || toYear === null) return SONG_KEY_FACTS.gap;
  return fromYear === toYear ? `${SONG_KEY_FACTS.gap}, ${fromYear}` : `${SONG_KEY_FACTS.gap}, ${fromYear} to ${toYear}`;
}

/**
 * The heading of a song page's one row (the size rule `one`): "Performed once" for a counted
 * performance; else the row's kind and "only", "Studio session only", "Fragment only".
 */
export function onePerformanceHeading(row: { kind: string }): string {
  const kind = performanceKindText(row);
  if (kind === null) return "Performed once";
  return `${kind.charAt(0).toUpperCase()}${kind.slice(1)} only`;
}

/** The words of the one row's line about the songs on each side: "between A and B", "after A", "before B". */
export const SIDE_WORDS = { between: "between", and: "and", after: "after", before: "before" } as const;

/** The labels of the song page's header lines (HSA-664), in the style of the credits: a label, then the value. */
export const SONG_HEADER_LABELS = {
  alsoCalled: "Also called",
  written: "Written",
  writtenFor: "Written for",
  usually: "Usually",
  creditedAs: "Credited as",
  traditional: "Traditional",
} as const;

/** The line under the credits when the only credit is the printed one (item 67). */
export const PRINTED_CREDIT_NOTE = "As printed on a release or in a book.";

/** The year chart's words (HSA-664): its name for a screen reader, and one bar's count. */
export const YEAR_CHART_WORDS = {
  name: (first: number, last: number) => `Performances by year, ${first} to ${last}`,
  bar: (year: number, count: number) => `${year}: ${count} ${count === 1 ? "performance" : "performances"}`,
} as const;

/** The song list's description and the headings of its counts: all say "documented" (HSA-442). */
export const SONG_LIST_WORDS = {
  // The page's old intro line is part of it (HSA-670): the page has no standing text.
  description: "Every song and instrumental Hunter performed, with the number of documented setlists and the first and last documented show. A song counts once per show; fragments and teases do not count.",
  colSetlists: "Documented setlists",
  colFirst: "First documented",
  colLast: "Last documented",
} as const;

/** The song list's other words (HSA-443): its table's name, its boxes, the plain headings and the tabs. */
export const SONG_LIST_FORM_WORDS = {
  caption: "Songs",
  search: "Search titles",
  colSong: "Song",
  tabs: "Written by",
  sang: "Sung by",
  sangFind: "Find a singer",
  with: "Played with",
  withFind: "Find a band or a person",
} as const;

/** The song list's tabs (HSA-443): who wrote the song (`writerKind`), "" for every song. */
export const WROTE_TABS: readonly { value: string; label: string }[] = [
  { value: "", label: "All" },
  { value: "hunter", label: "Hunter alone" },
  { value: "hunter-and-others", label: "Hunter with others" },
  { value: "others", label: "Others" },
  { value: "traditional", label: "Traditional" },
];


/** The link under a song's title to a page with its words (item 121): "Lyrics and notes on Whitegum". */
export function lyricsLinkText(site: string): string {
  return `Lyrics and notes on ${site}`;
}

/** A play's mark (the counting module's `playMark`) in words. */
export function playMarkText(mark: PlayMark): string | null {
  if (mark === "only") return ONLY_LABEL;
  if (mark === "first") return FIRST_LABEL;
  if (mark === "final") return FINAL_LABEL;
  return null;
}

/** The pill of a song in the song list that was only heard (HSA-581): "fragment", "quote, aborted start". */
export function heardOnlyPill(kinds: readonly string[]): string | null {
  return kinds.length === 0 ? null : kinds.map((kind) => (kind === "aborted" ? "aborted start" : kind)).join(", ");
}

/** The count cell of a song only heard: it has no plays, so no number (HSA-581). */
export const HEARD_ONLY_COUNT = "—";

/** The word for a row that is not a plain play: heard only ("fragment", "aborted start"). A probable play is a plain play (HSA-411). */
export function performanceKindText(row: { kind: string }): string | null {
  if (row.kind !== "played") return row.kind === "aborted" ? "aborted start" : row.kind;
  return null;
}

/** The notes of a row of the performance table: its mark, then how it was heard. Empty for a plain play. */
export function performanceNotes(row: { kind: string; mark: PlayMark }): string[] {
  return [playMarkText(row.mark), performanceKindText(row)].filter((note): note is string => note !== null);
}

/** The small label by the date of a muted row of the table: "fragment", "quote", "aborted start". Null for a counted play. */
export function mutedRowLabel(row: { kind: string }): string | null {
  return performanceKindText(row);
}

/** A gap in the table's Gap column: the number of shows, or a dash when the row has none (a debut, a heard row). */
export function gapCellText(gap: number | null): string {
  return gap === null ? "—" : String(gap);
}

/** "42 documented setlists": a count of plays, which are counted over documented setlists, never over dates. */
export function setlistsText(count: number): string {
  return `${count} documented ${count === 1 ? "setlist" : "setlists"}`;
}

/** "Documented in 42 setlists" for a row of the song list. */
export function playsText(plays: number): string {
  return `Documented in ${plays} ${plays === 1 ? "setlist" : "setlists"}`;
}

/** True for the usual work kind, a song, compared without regard to case. */
export function isUsualWorkKind(kindName: string): boolean {
  return kindName.trim().toLowerCase() === "song";
}

/**
 * The kind a new work takes: the usual one, else the first of the list (in list order). The show
 * editor's new work in a row and the admin's "New song" both take it (HSA-401).
 */
export function usualWorkKindId(kinds: ReadonlyArray<{ id: number; name: string }>): number | null {
  return (kinds.find((kind) => isUsualWorkKind(kind.name)) ?? kinds[0])?.id ?? null;
}

/** What the song page says under the title of a work that has only a working title. The page has no Kind fact. */
export const WORKING_TITLE_NOTE = "Working title";
