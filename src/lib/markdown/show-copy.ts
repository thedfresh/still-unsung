import type { PublicRecording, PublicShow } from "@/lib/data/public/show-types";
import type { PublicRelease } from "@/lib/data/public/show-releases";
import { showPageTitle } from "@/lib/data/labels";
import {
  FRAGMENT_OF,
  HUNTER_PROBABLY_SAT_OUT_LEAD,
  HUNTER_SAT_OUT_LEAD,
  satOutNote,
  MORE_TALK_WORDS,
  NO_SETLIST_LINE,
  SANG_LABEL,
  SETLIST_KEY_WORDS,
  SHOW_SECTION_TITLES,
  SONG_NOTES_TITLE,
  STOPPED_WORD,
  TAPE_CUT_MARK,
  TAPE_CUT_MEANING,
  UNNAMED_SINGER_LEAD,
  attributedWords,
  dateWithTime,
  emptySetWords,
  headingDate,
  hunterAbsentNote,
  hunterPartNote,
  placeLineText,
  quotedWords,
  setLabelOf,
  showBillWords,
  showTypeNote,
  statCountAside,
  statKindLabel,
} from "@/lib/data/wording";
import { absoluteLinks, canonicalUrl, copyEnd } from "@/lib/markdown/copy-ends";
import { hunterPartNeedsLine } from "@/lib/shows/journal-notes";
import { buildPerformanceNotes, keyOf, type NoteSong } from "@/lib/shows/performance-notes";
import { groupShowStats, type ShowStatLines, type StatSong } from "@/lib/shows/show-stats";
import { hasSetlist, lineupText, type SetlistSet, type ShowSetlist, type StageTalkEntry, type TalkLine } from "@/lib/shows/setlist";
import { noteParts, type LineEntry, type LineNote } from "@/lib/shows/setlist-line";
import { showViewHref } from "@/lib/shows/show-views";
import { whoPlayed } from "@/lib/shows/who-played";
import { sourcesBoxNames } from "@/lib/shows/sources-box";

/** One piece of the line as plain words: its titles, its note numbers, and its marks. */
function entryText(entry: LineEntry, set: SetlistSet): string {
  const titles = entry.titles
    .map((title) => `${title.title}${title.doubt ? ` (${title.doubt})` : ""}${title.partial ? " (partial)" : ""}${title.fromMemory ? ` (${SETLIST_KEY_WORDS.fromMemory})` : ""}`)
    .join(" / ");
  const marks = entry.marks.length > 0 ? ` [${entry.marks.join(", ")}]` : "";
  const satOut = entry.satOut && !set.absenceSaid ? ` (${satOutNote(entry.probably)})` : "";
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

/**
 * The setlist as the page words it. A show with no song has one line, "No setlist is known",
 * said only when the show took place: a canceled or spurious show says nothing.
 */
function setlistSection(show: PublicShow, setlist: ShowSetlist): string[] {
  if (!hasSetlist(show.sets)) return show.tookPlace ? ["## Setlist", "", NO_SETLIST_LINE] : [];
  const runsOn = setlist.sets.some((set) => set.line.some((entry) => entry.joinsNext));
  const cut = setlist.sets.some((set) => set.line.some((entry) => entry.cutBefore || entry.cutAfter));
  const key = [runsOn ? "A “>” means the song runs into the next." : null, cut ? `“${TAPE_CUT_MARK}” means: ${TAPE_CUT_MEANING}` : null].filter(Boolean).join(" ");
  const notes = setlist.notes.map((note, at) => `${at + 1}. ${noteText(note)}`);
  return [
    "## Setlist",
    "",
    ...setlist.sets.flatMap((set) => [...setLines(set), ""]),
    ...(key ? [key] : []),
    ...(setlist.allReleased || notes.length > 0 ? ["", `### ${SONG_NOTES_TITLE}`, ""] : []),
    ...(setlist.allReleased ? [noteText(setlist.allReleased), ""] : []),
    ...notes,
    "",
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

/** A song named in On stage, as the page words it: a fragment "fragment of X", an aborted song "X, stopped". */
function noteSongText(song: NoteSong): string {
  const title = `${song.href ? `[${song.title}](${song.href})` : song.title}${song.doubt ? ` (${song.doubt})` : ""}`;
  if (song.aborted) return `${title}, ${STOPPED_WORD}`;
  return song.fragment ? `${FRAGMENT_OF} ${title}` : title;
}

/** On stage as the page words it: the bill, one line per person with the songs they sang, then the lines of unnamed singers and sat-out songs. */
function onStageSection(show: PublicShow): string[] {
  const singers = buildPerformanceNotes(show.sets, show.lineup);
  const lineup = whoPlayed(show.lineup, show.sets);
  const byKey = new Map(singers.people.map((person) => [person.key, person]));
  const listed = new Set(lineup.map((line) => keyOf(line)));
  const sang = (songs: readonly NoteSong[] | undefined) => (songs && songs.length > 0 ? `; ${SANG_LABEL} ${songs.map(noteSongText).join(", ")}` : "");
  const people = [
    ...lineup.map((line) => `- ${lineupText(line)}${sang(byKey.get(keyOf(line) ?? "")?.sang)}`),
    ...singers.people.filter((person) => !listed.has(person.key)).map((person) => `- ${person.name}${sang(person.sang)}`),
  ];
  const bill = showBillWords(show);
  const lines = [
    ...(singers.unnamedSung.length > 0 ? [`${UNNAMED_SINGER_LEAD} ${singers.unnamedSung.map(noteSongText).join(", ")}.`] : []),
    ...(singers.satOut.length > 0 ? [`${HUNTER_SAT_OUT_LEAD} ${singers.satOut.map(noteSongText).join(", ")}.`] : []),
    ...(singers.probablySatOut.length > 0 ? [`${HUNTER_PROBABLY_SAT_OUT_LEAD} ${singers.probablySatOut.map(noteSongText).join(", ")}.`] : []),
  ];
  if (!bill && people.length === 0 && lines.length === 0) return [];
  return [`## ${SHOW_SECTION_TITLES.onStage}`, "", ...(bill ? [bill, ""] : []), ...(people.length > 0 ? [...people, ""] : []), ...lines.flatMap((line) => [line, ""])];
}

/** Firsts and lasts as the page words it: one line per kind of count, the songs in setlist order. */
function statsSection(stats: ShowStatLines): string[] {
  const groups = groupShowStats(stats);
  if (groups.length === 0) return [];
  const song = (item: StatSong, aside: string | null) => `${item.href ? `[${item.title}](${item.href})` : item.title}${item.doubt ? ` (${item.doubt})` : ""}${aside ? ` (${aside})` : ""}`;
  const lines = groups.map((group) => `- ${statKindLabel(group.kind, group.songs.length)}: ${group.songs.map(({ song: item, count }) => song(item, statCountAside(count))).join(", ")}`);
  return [`## ${SHOW_SECTION_TITLES.firstsAndLasts}`, "", ...lines, ""];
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
 * The markdown copy of a show (HSA-654): what the Complete view shows, in its order, with the same
 * facts and the same doubts, from the same wording modules: the date with its label, the place, the
 * band, the type, the scheduled time, the setlist with its notes, the flagged stage talk, on stage
 * with who sang, firsts and lasts, about this show, the recordings and the names of the sources.
 * Not the Verbose or the Sources view. It never holds Hunter's journal entries (not under the
 * site's license), a private record or lyrics. Pure: the setlist is built by `getCompleteSetlist`,
 * with its markdown notes already resolved (`renderText`); `aboutTexts` are the show's page text
 * and its notes but the journal entries, resolved the same way.
 */
export function showCopy(
  show: PublicShow,
  setlist: ShowSetlist,
  releases: readonly PublicRelease[],
  stats: ShowStatLines,
  aboutTexts: readonly string[],
  origin: string,
  accessed: Date,
): string {
  const { label, clock } = show.timeParts;
  const title = showPageTitle(show);
  const url = canonicalUrl(origin, showViewHref(show.slug, "complete"));
  const place = placeLineText(show.placeLine, show.placeCertainty);
  const sources = sourcesBoxNames(show.sourcesBox);
  const type = showTypeNote(show.showType);
  const facts = [
    `- Date: ${dateWithTime(headingDate(show.date), label)}`,
    ...(clock ? [`- Scheduled time: ${clock}`] : []),
    ...(place ? [`- Place: ${place}`] : []),
    ...(show.band ? [`- Band: ${show.band.name}`] : []),
    ...(type ? [`- Type: ${type}`] : []),
    ...(show.statusWords ? [`- Status: ${show.statusWords}${show.statusDoubt ? ` (${show.statusDoubt})` : ""}`] : []),
    ...(show.tookPlace && show.statusDoubt ? [`- Status: ${show.statusDoubt}`] : []),
    ...(show.event ? [`- Event: ${show.event}`] : []),
    ...(show.billedAs ? [`- Billed as: ${show.billedAs}`] : []),
    ...[hunterAbsentNote(show.hunterAbsent), hunterPartNeedsLine(show) ? hunterPartNote(show.hunterCertainty) : null].filter((note) => note !== null).map((note) => `- ${note}`),
  ];
  const lines = [
    `# ${title}`,
    "",
    ...facts,
    "",
    ...setlistSection(show, setlist),
    ...talkSection(setlist, canonicalUrl(origin, showViewHref(show.slug, "verbose"))),
    ...onStageSection(show),
    ...statsSection(stats),
    ...(aboutTexts.length > 0 ? [`## ${SHOW_SECTION_TITLES.about}`, "", ...aboutTexts.flatMap((text) => [text, ""])] : []),
    ...recordingsSection(show.recordings, releases),
    ...(sources.length > 0 ? ["## Sources", "", ...sources.map((name) => `- ${name}`), ""] : []),
    ...copyEnd({ title, url, accessed }),
    "",
  ];
  return absoluteLinks(lines.join("\n"), origin);
}
