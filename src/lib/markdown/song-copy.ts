import type { PublicPerformance, PublicPerformances, PublicShowLabel, PublicWorkPage } from "@/lib/data/public/work-types";
import { SONG_FACT_LABELS, WORKING_TITLE_NOTE, creditView, dateWithTime, performanceNotes, placeLineText, publicDate, showsText, songSummary } from "@/lib/data/wording";
import { absoluteLinks, canonicalUrl, copyEnd } from "@/lib/markdown/copy-ends";
import { publicHref } from "@/lib/record-links";

/** A show as a line of a list: its date and place, linked to its address when it has one. */
function showText(show: PublicShowLabel): string {
  const words = [dateWithTime(publicDate(show.date).text, show.timeText), placeLineText(show.placeLine, show.placeCertainty)].filter(Boolean).join(", ");
  const path = show.slug ? publicHref("Show", show.slug) : null;
  return path ? `[${words}](${path})` : words;
}

/** One performance: the show, then what it was if it did not count as a play, and the set. */
function performanceLine(play: PublicPerformance): string {
  // As the page's table: the type of a show that does not count is said once, after the band; the set and the notes follow.
  const notes = performanceNotes(play.showKind ? { ...play, kind: "played" } : play);
  const facts = [play.showKind, play.set, ...notes].filter((fact, at, all): fact is string => Boolean(fact) && all.findIndex((other) => other?.toLowerCase() === fact?.toLowerCase()) === at);
  return `- ${showText(play.show)}${facts.length > 0 ? ` (${facts.join("; ")})` : ""}`;
}

/** The credits as the song page words them: "Words and music: Jane Doe". */
function creditLines(work: PublicWorkPage): string[] {
  const view = creditView(work.credits);
  return [
    ...(work.traditional ? ["- Traditional"] : []),
    ...view.main.map((line) => `- ${line.role}: ${line.names}`),
    ...(view.creditedAs.length > 0 ? [`- Credited as: ${view.creditedAs.map((line) => `${line.role.toLowerCase()}, ${line.names}`).join("; ")}`] : []),
  ];
}

function countLines(plays: PublicPerformances): string[] {
  if (plays.total === 0 || !plays.first || !plays.last) return [];
  return [
    `- ${SONG_FACT_LABELS.played}: ${showsText(plays.total)}`,
    ...(plays.total === 1
      ? [`- ${SONG_FACT_LABELS.only}: ${showText(plays.first)}`]
      : [`- ${SONG_FACT_LABELS.first}: ${showText(plays.first)}`, `- ${SONG_FACT_LABELS.last}: ${showText(plays.last)}`]),
    ...(plays.longestGap && plays.longestGap.gap > 0 ? [`- ${SONG_FACT_LABELS.gap}: ${showsText(plays.longestGap.gap)}, ${SONG_FACT_LABELS.gapBetween} ${showText(plays.longestGap.from)} and ${showText(plays.longestGap.show)}`] : []),
  ];
}

/**
 * The markdown copy of a song (HSA-654): what the song page shows: its credits, its counts and the
 * list of its shows, each with its address. It reads the page's data and wording, and never holds
 * lyrics or a private record (the page has none). `notes` are the song's public notes, with
 * their wikilinks already resolved (`renderText`).
 */
export function songCopy(work: PublicWorkPage, plays: PublicPerformances<PublicPerformance>, notes: readonly string[], origin: string, accessed: Date): string {
  const url = canonicalUrl(origin, publicHref("Work", work.slug) ?? `/songs/${work.slug}`);
  const credits = creditLines(work);
  const counts = countLines(plays);
  const lines = [
    `# ${work.title}`,
    "",
    ...(work.workingTitle ? [WORKING_TITLE_NOTE, ""] : []),
    ...(work.alsoKnownAs.length > 0 ? [`Also known as: ${work.alsoKnownAs.join("; ")}`, ""] : []),
    songSummary(work, plays),
    "",
    ...(credits.length > 0 ? ["## Credits", "", ...credits, ""] : []),
    ...(counts.length > 0 ? ["## Counts", "", ...counts, ""] : []),
    ...(notes.length > 0 ? ["## Notes", "", ...notes.flatMap((note) => [note, ""])] : []),
    ...(plays.rows.length > 0 ? ["## Shows", "", ...plays.rows.map(performanceLine), ""] : []),
    ...copyEnd({ title: work.title, url, accessed }),
    "",
  ];
  return absoluteLinks(lines.join("\n"), origin);
}
