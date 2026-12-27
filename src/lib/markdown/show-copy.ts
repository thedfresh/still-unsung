import type { PublicRecording, PublicShow } from "@/lib/data/public/show-types";
import type { PublicRelease } from "@/lib/data/public/show-releases";
import { showTitle } from "@/lib/data/labels";
import { HUNTER_SAT_OUT_NOTE, MORE_TALK_WORDS, SONG_NOTES_TITLE, TAPE_CUT_MARK, TAPE_CUT_MEANING, attributedWords, emptySetWords, headingDate, placeLineText, publicDate, quotedWords, setLabelOf, showBillWords } from "@/lib/data/wording";
import { absoluteLinks, canonicalUrl, copyEnd } from "@/lib/markdown/copy-ends";
import { lineupText, type SetlistSet, type ShowSetlist, type StageTalkEntry, type TalkLine } from "@/lib/shows/setlist";
import { noteParts, type LineEntry, type LineNote } from "@/lib/shows/setlist-line";
import { showViewHref } from "@/lib/shows/show-views";
import { whoPlayed } from "@/lib/shows/who-played";
import { sourcesBoxNames } from "@/lib/shows/sources-box";

/** One piece of the line as plain words: its titles, its note numbers, and its marks. */
function entryText(entry: LineEntry, set: SetlistSet): string {
  const titles = entry.titles.map((title) => `${title.title}${title.doubt ? ` (${title.doubt})` : ""}${title.partial ? " (partial)" : ""}`).join(" / ");
  const marks = entry.marks.length > 0 ? ` [${entry.marks.join(", ")}]` : "";
  const satOut = entry.satOut && !set.absenceSaid ? ` (${HUNTER_SAT_OUT_NOTE})` : "";
  return `${entry.cutBefore ? `${TAPE_CUT_MARK} ` : ""}${titles}${marks}${satOut}${entry.cutAfter ? ` ${TAPE_CUT_MARK}` : ""}`;
}

/** The run-on line of a set: ">" for a segue, a comma otherwise. */
function lineText(set: SetlistSet): string {
  if (set.line.length === 0) return emptySetWords(set.satOut);
  return set.line.map((entry, at) => `${entryText(entry, set)}${at === set.line.length - 1 ? "" : entry.joinsNext ? " >" : ","}`).join(" ");
}

/** A set: its name in bold, its band, its line, then its facts and its own notes. */
function setLines(set: SetlistSet): string[] {
  const name = set.band ? `${set.label ? `${setLabelOf(set.label)} ` : ""}(${set.band})` : setLabelOf(set.label);
  const lineup = set.lineup.length > 0 ? [`Lineup for this set: ${set.lineup.map(lineupText).join("; ")}`] : [];
  const facts = [...lineup, ...(set.incomplete ? [set.incomplete] : [])];
  return [`**${name}:** ${lineText(set)}`, ...facts, ...set.notes.map((note) => note.body)];
}

/** A numbered note as plain markdown: a song's own note as it is, a plain note with its works linked. */
function noteText(note: LineNote): string {
  if (note.markdown) return note.text;
  const words = noteParts(note).map((part) => (typeof part === "string" ? part : `[${part.title}](${part.href})`));
  return `${words.join("")}.`;
}

function setlistSection(setlist: ShowSetlist): string[] {
  if (setlist.sets.length === 0) return ["## Setlist", "", "No setlist is known."];
  const cut = setlist.sets.some((set) => set.line.some((entry) => entry.cutBefore || entry.cutAfter));
  const notes = setlist.notes.map((note, at) => `${at + 1}. ${noteText(note)}`);
  return [
    "## Setlist",
    "",
    ...setlist.sets.flatMap((set) => [...setLines(set), ""]),
    `A “>” means the song runs into the next.${cut ? ` “${TAPE_CUT_MARK}” means: ${TAPE_CUT_MEANING}` : ""}`,
    ...(setlist.allReleased || notes.length > 0 ? ["", `### ${SONG_NOTES_TITLE}`, ""] : []),
    ...(setlist.allReleased ? [noteText(setlist.allReleased), ""] : []),
    ...notes,
  ];
}

/** One turn of a talk as a quotation: a fragment as a direction, a speaker's words with no quote marks. */
function talkLine(line: TalkLine): string | null {
  const lead = line.fragment ? `[${line.fragment.lead} ${line.fragment.title}${line.fragment.doubt ? ` (${line.fragment.doubt})` : ""}] ` : line.speaker ? `${line.speaker.name}${line.speaker.doubt ? ` (${line.speaker.doubt})` : ""}: ` : "";
  if (!line.text) return lead ? `> ${lead.trim()}` : null;
  const words = line.isWords ? (line.speaker || line.fragment ? attributedWords(line.text) : quotedWords(line.text)) : line.text;
  return `> ${lead}${words.replace(/\n/g, "\n> ")}`;
}

function talkSection(setlist: ShowSetlist, verboseUrl: string): string[] {
  if (setlist.talk.length === 0 && !setlist.talkLeftOut) return [];
  const entries = setlist.talk.flatMap((entry: StageTalkEntry) => [`**${entry.lead}${entry.interview ? ` · ${entry.interview}` : ""}**`, "", ...entry.lines.flatMap((line) => talkLine(line) ?? []).flatMap((line) => [line, ">"]).slice(0, -1), ""]);
  const more = setlist.talkLeftOut ? [`${MORE_TALK_WORDS.before} [${MORE_TALK_WORDS.link}](${verboseUrl})${MORE_TALK_WORDS.after}`] : [];
  return ["## Stage talk", "", ...entries, ...more, ""];
}

function recordingText(recording: PublicRecording): string {
  const facts = [recording.type, recording.taper ? `taper ${recording.taper}` : null, recording.lengthMinutes ? `${recording.lengthMinutes} minutes` : null, recording.inCirculation ? "in circulation" : "not in circulation"];
  const links = recording.links.map((link) => `[${link.label}](${link.url})`);
  return `- ${[...facts.filter(Boolean), ...links].join(", ")}`;
}

function recordingsSection(recordings: readonly PublicRecording[], releases: readonly PublicRelease[]): string[] {
  if (recordings.length === 0 && releases.length === 0) return [];
  const released = releases.map((release) => `- Release: ${release.title}${release.year ? ` (${release.year})` : ""}${release.links.map((link) => `, [${link.service}](${link.url})`).join("")}`);
  return ["## Recordings", "", ...recordings.map(recordingText), ...released, ""];
}

/**
 * The markdown copy of a show (HSA-654): what the Complete view shows, in its order: the date, the
 * place, the band, the setlist with its notes, the flagged stage talk, who played, the recordings
 * and the names of the sources. Not the Verbose or the Sources view. It reads the same data and
 * wording modules as the page, and holds no private record and no lyrics. Pure: the setlist is
 * built by `getCompleteSetlist`, with its markdown notes already resolved (`renderText`).
 */
export function showCopy(show: PublicShow, setlist: ShowSetlist, releases: readonly PublicRelease[], origin: string, accessed: Date): string {
  const title = `${showTitle(show)}, ${publicDate(show.date).text}`;
  const url = canonicalUrl(origin, showViewHref(show.slug, "complete"));
  const place = placeLineText(show.placeLine, show.placeCertainty);
  const who = whoPlayed(show.lineup, show.sets).map(lineupText);
  const sources = sourcesBoxNames(show.sourcesBox);
  const facts = [
    `- Date: ${headingDate(show.date)}`,
    ...(place ? [`- Place: ${place}`] : []),
    ...(show.band ? [`- Band: ${show.band.name}`] : []),
    ...(show.statusWords ? [`- Status: ${show.statusWords}${show.statusDoubt ? ` (${show.statusDoubt})` : ""}`] : []),
    ...(show.event ? [`- Event: ${show.event}`] : []),
    ...(showBillWords(show) ? [`- ${showBillWords(show)}`] : []),
  ];
  const lines = [
    `# ${title}`,
    "",
    ...facts,
    "",
    ...setlistSection(setlist),
    "",
    ...talkSection(setlist, canonicalUrl(origin, showViewHref(show.slug, "verbose"))),
    ...(who.length > 0 ? ["## Who played", "", ...who.map((line) => `- ${line}`), ""] : []),
    ...recordingsSection(show.recordings, releases),
    ...(sources.length > 0 ? ["## Sources", "", ...sources.map((name) => `- ${name}`), ""] : []),
    ...copyEnd({ title, url, accessed }),
    "",
  ];
  return absoluteLinks(lines.join("\n"), origin);
}
