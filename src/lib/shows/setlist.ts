/**
 * The setlist of the Show view, derived from the public segments. Pure functions: no database,
 * no React. The rules (the view-level grid, column "Show"):
 *
 * - Each set reads as one running line of songs: ">" for a segue, a comma otherwise. What the
 *   line holds, and its numbered notes, is `setLine` (HSA-491): fragments and talk leave the
 *   line; a partial song has a mark, an aborted song a note, each in its place; a song's guests and its own
 *   public notes join the same numbered notes, shared in the show.
 * - The line holds titles only (HSA-569). "To the tune of …" and a doubt that it was played are
 *   numbered notes. Who sang shows by the title's colour (`singersOfItem`) and in the Performance
 *   notes (`performance-notes.ts`). A cut at a song's start or end is a "tape cut" mark on the
 *   line (`setLine`); which song the cut fell in, gaps and the singers' footnotes (`songNotes`)
 *   stay in the Verbose view, on its row.
 * - A doubt that it is this work is the "?" mark after the title (`markedTitleOf`).
 * - The Show view has no song numbers (HSA-325); the Details view keeps them (`details.ts`).
 * - Talk and interview segments are not songs: they are not in the line, and the Stage talk
 *   section names each by the songs beside it and shows the words as heard when they are
 *   public, else the summary.
 * - A song Hunter sat out (item 153) keeps its place, in grey. Its footnote (`satOutNote`,
 *   which says "probably" when his absence is probable) is in the Verbose view; the Performance notes list it. A set he sat
 *   out greys all its rows, with no footnote per row: the set's lineup line says so.
 */
import type { PublicLineupLine, PublicNote, PublicSegment, PublicSet } from "@/lib/data/public/show-types";
import type { SegmentQuote } from "@/lib/data/public/show-details";
import type { PublicRelease } from "@/lib/data/public/show-releases";
import { publicHref } from "@/lib/record-links";
import { isTalk } from "@/lib/data/setlist/numbers";
import { satOutNote, joinWords, quoteNote, releasedNote, allReleasedNote, leadVocalsNote, publicCertaintyNote, publicCertaintyWords, deliveryWords, guestLine, incompleteNote, interviewNote, performerRole, talkFragmentLead, talkLead } from "@/lib/data/wording";
import { sortByName } from "@/lib/order/names";
import { singersOfItem } from "@/lib/shows/singers";
import { numberNotes, probablySatOut, setLine, titleAbsence, type LineEntry, type LineNote, type PlainTitle } from "./setlist-line";
import { shownTalk, type StageTalkEntry, type TalkLine } from "./stage-talk";

export interface SetlistSet {
  id: number;
  label: string;
  band: string | null;
  notes: PublicNote[];
  lineup: PublicLineupLine[];
  /** Why the setlist of the set is incomplete, in words; null when nothing is claimed. */
  incomplete: string | null;
  /** Hunter sat out the whole set: every row is grey. */
  satOut: boolean;
  /** The set's own lineup line says it (`setAbsenceSaid`): then no row repeats the footnote. */
  absenceSaid: boolean;
  /** The pieces of the line (`setLine`). */
  line: LineEntry[];
}

export type { StageTalkEntry, TalkLine };

export interface ShowSetlist {
  sets: SetlistSet[];
  /** The notes of the line, by number: note 1 is `notes[0]`. One note, one number, in the whole show. */
  notes: LineNote[];
  /** The note of a show whose every song is on a release, with no number; null with no such release. */
  allReleased: LineNote | null;
  talk: StageTalkEntry[];
  /** The flag left talk out of `talk`: the Stage talk section links to the Verbose view. */
  talkLeftOut: boolean;
}

/**
 * The title of a song item, and the doubt that it is this song, apart: a drawn title has the "?"
 * mark (`UncertainMark`). A work that is not public never shows its title.
 */
export function markedTitleOf(segment: PublicSegment): { title: string; doubt?: string } {
  if (segment.workIsHidden) return { title: "Title not public" };
  if (segment.workTitle !== null) {
    const doubt = publicCertaintyWords(segment.workCertainty);
    return doubt ? { title: segment.workTitle, doubt } : { title: segment.workTitle };
  }
  return { title: segment.delivery === "RECORDING_PLAYED" ? "Recording played" : "Unknown song" };
}

/** The title inside a sentence, with its doubt in words: "Before Alpha (possible)". */
export function titleOf(segment: PublicSegment): string {
  const { title, doubt } = markedTitleOf(segment);
  return doubt ? `${title} (${doubt})` : title;
}

/** "to the tune of …" after a title, when the song is sung to another song's tune. */
export function asideOf(segment: PublicSegment): string | null {
  if (!segment.tuneFrom) return null;
  return `to the tune of ${segment.tuneFrom.title ?? "a song whose title is not public"}${publicCertaintyNote(segment.tuneFrom.certainty)}`;
}

/** A lineup line in words: "with Jane Doe on bass" (a guest, `guestLine`), "John Roe (bass), absent, possible" or "Ann Poe, possible" (a member). */
export function lineupText(line: PublicLineupLine): string {
  if (line.role === "guest") return guestLine(line.name, line.instruments, line.certainty, line.where);
  const instruments = line.instruments.length > 0 ? ` (${line.instruments.join(", ")})` : "";
  const words = publicCertaintyWords(line.certainty);
  const part = line.role === "member" ? (words ? `, ${words}` : "") : `, ${performerRole(line.role, line.certainty)}`;
  return `${line.name}${instruments}${part}`;
}

/** Words for a doubt that a song was played. "Probable" is reported from someone's memory (item 202): the Verbose view says it, and the Complete line's key. */
const PLAYED: Record<string, string> = {
  PROBABLE: "Reported from someone's memory.",
  POSSIBLE: "Possibly played: reported, but not on the known recording.",
  UNKNOWN: "Not known if it was played.",
};

function extentNotes(segment: PublicSegment): string[] {
  // The footnote adds its own full stop, so the portion note's closing one is dropped.
  const note = segment.portionNote?.replace(/\.$/, "") ?? "";
  const portion = note ? `: ${note}` : "";
  switch (segment.extent) {
    case "PARTIAL":
      return [`Partial${portion || ": only part of the song"}.`];
    case "FRAGMENT":
      return [`A fragment or tease${portion}. It is not counted as a song.`];
    case "ABORTED":
      return [`Aborted: started, then stopped${portion}. It is not counted as a song.`];
    default:
      return note ? [`Portion: ${note}.`] : [];
  }
}

function deliveryNotes(segment: PublicSegment): string[] {
  switch (segment.delivery) {
    case "SUNG_A_CAPPELLA":
      return ["Sung a cappella."];
    case "PLAYED":
      return ["Played with no words."];
    case "SPOKEN":
      return ["Spoken, not sung."];
    case "RECORDING_PLAYED":
      return ["A recording played on air, not a live performance. It is not counted as a song."];
    default:
      return [];
  }
}

const capitalFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function peopleNotes(segment: PublicSegment): string[] {
  const out: string[] = [];
  // Who sang is decided once (`singersOfItem`): the lead entries, else the work's default singers.
  const singers = singersOfItem(segment).people;
  if (singers.length > 0) out.push(leadVocalsNote(singers.map((singer) => singer.name)));
  if (segment.deliveredBy) {
    const verb = (deliveryWords(segment.delivery) ?? "performed") === "sung" ? "Sung" : "Performed";
    out.push(`${verb} by ${segment.deliveredBy}${publicCertaintyNote(segment.deliveredByCertainty)}.`);
  }
  // A lead of one part sang beside the song's singer: "lead on the bridge: Dana Part". An unknown one adds nothing.
  for (const vocal of segment.vocals) {
    if (vocal.role === "LEAD" && vocal.partWords && vocal.name) out.push(`${vocal.partWords}: ${vocal.name}.`);
  }
  // Whether Hunter sat out is the counting module's call (`PublicSegment.hunterSatOut`): one footnote, whatever the lines say.
  if (segment.hunterSatOut) out.push(satOutNote(probablySatOut(segment)));
  return [...out, ...songLineupLines(segment).map((line) => `${line}.`)];
}

/** "A, B or C": a list of people who sat out (item 225). */
function joinOr(parts: readonly string[]): string {
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} or ${parts[parts.length - 1]}`;
}

/** A person who sat out, as the song's line names them: the name and the instrument, "A (bass)"; the doubt is added apart. */
const sitterText = (line: PublicLineupLine): string => lineupText({ ...line, role: "member", certainty: "CONFIRMED" });

/**
 * A song's own lineup lines, with no full stop: "With Jane Doe on bass", "Without John Roe (bass)
 * or Sam Poe". Everyone who sat out is in one "Without" line, at the place of the first; a person
 * whose absence is in doubt keeps their own line, so the doubt stays with them (item 225). Hunter
 * sitting out is said apart.
 */
function songLineupLines(segment: PublicSegment): string[] {
  const lines = segment.lineup.filter((line) => !(line.isHunter && line.role === "absent"));
  const sure = lines.filter((line) => line.role === "absent" && publicCertaintyWords(line.certainty) === null);
  const out: string[] = [];
  for (const line of lines) {
    if (line.role !== "absent") out.push(line.role === "guest" ? capitalFirst(lineupText(line)) : `With ${lineupText(line)}`);
    else if (!sure.includes(line)) out.push(`Without ${lineupText({ ...line, role: "member" })}`);
    else if (line === sure[0]) out.push(`Without ${joinOr(sure.map(sitterText))}`);
  }
  return out;
}

/**
 * A song's lineup as one note for the Complete line, as the old site did (user, 2026-12-12): the
 * guests and members it adds in one clause, "With A on bass, B on keyboards and C (drums)"; a
 * guest with a doubt and a member who sat out keep their own clauses, after a semicolon. Null
 * when the song adds no one.
 */
function songLineupNote(segment: PublicSegment): string | null {
  const joined: string[] = [];
  const apart: string[] = [];
  const sat: string[] = [];
  // By name, so the same people on two songs read the same and share one note.
  const lines = sortByName(segment.lineup, (line) => line.name ?? "");
  for (const line of lines) {
    if (line.isHunter && line.role === "absent") continue;
    // Everyone who sat out shares one clause; a doubtful absence keeps its own words (item 225).
    if (line.role === "absent") (publicCertaintyWords(line.certainty) === null ? sat : apart).push(publicCertaintyWords(line.certainty) === null ? sitterText(line) : `without ${lineupText({ ...line, role: "member" })}`);
    else if (line.role !== "guest") joined.push(lineupText(line));
    else {
      const text = lineupText(line);
      if (text.startsWith("with ")) joined.push(text.slice("with ".length));
      else apart.push(text);
    }
  }
  const clauses = [...(joined.length > 0 ? [`with ${joinWords(joined)}`] : []), ...(sat.length > 0 ? [`without ${joinOr(sat)}`] : []), ...apart];
  return clauses.length > 0 ? capitalFirst(clauses.join("; ")) : null;
}

/**
 * A song's notes that join the Complete line's numbered notes: the tune and a doubt that it was
 * played, its lineup in one note (every guest on the song, HSA-569), then its own public notes.
 */
function songLineNotes(segment: PublicSegment, quotes: readonly SegmentQuote[], releases: readonly PublicRelease[]): LineNote[] {
  // Most songs have none of these: no tune, no doubt, no lineup, no quote, no release, no note (HSA-630).
  if (!segment.tuneFrom && segment.playedCertainty === "CONFIRMED" && segment.lineup.length === 0 && quotes.length === 0 && releases.length === 0 && segment.notes.length === 0) return [];
  const lineup = songLineupNote(segment);
  const plain = [...playNotes(segment), ...(lineup ? [lineup] : [])].map((text) => ({ text, markdown: false }));
  const quoted = quoteLineNote(quotes);
  const released = releaseLineNote(releases);
  return [...plain, ...(quoted ? [quoted] : []), ...(released ? [released] : []), ...segment.notes.map((note) => ({ text: note.body, markdown: true }))];
}

/** The releases a song is on as one note (item 213): "Released on X and Y". A release with a page of its own is a link. Songs on the same releases share the note. */
function releaseLineNote(releases: readonly PublicRelease[], words: (titles: readonly string[]) => string = releasedNote): LineNote | null {
  if (releases.length === 0) return null;
  const links = releases.flatMap((release) => (release.href ? [{ title: release.title, href: release.href }] : []));
  return { text: words(releases.map((release) => release.title)), markdown: false, ...(links.length > 0 ? { links } : {}) };
}

/**
 * The releases that hold every song of the show, in the order of the first song's releases. Such a
 * release is one note with no number, not the same note on each song. A show of one song keeps
 * the song's own note. Talk is not a song.
 */
function wholeShowReleases(sets: readonly PublicSet[], releases: ReadonlyMap<number, readonly PublicRelease[]>): PublicRelease[] {
  const songs = sets.flatMap((set) => set.segments.filter((segment) => !isTalk(segment)));
  if (songs.length < 2) return [];
  const first = releases.get(songs[0].id) ?? [];
  return first.filter((release) => songs.every((song) => (releases.get(song.id) ?? []).some((held) => held.id === release.id)));
}

/** The works a song quotes as one note, like its fragments (HSA-579): "Quotes X and Y", each title a link to its page. */
function quoteLineNote(quotes: readonly SegmentQuote[]): LineNote | null {
  if (quotes.length === 0) return null;
  const text = quoteNote(quotes.map((quote) => `${quote.title}${publicCertaintyNote(quote.certainty)}`));
  const links = quotes.flatMap((quote) => {
    const href = publicHref("Work", quote.slug);
    return href ? [{ title: quote.title, href }] : [];
  });
  return { text, markdown: false, links };
}

/**
 * Whether the set's own lineup line says Hunter was absent. The counting module decides that he
 * sat out (`PublicSet.hunterSatOut`), private entries too; only a public line says it on the page.
 * With no such line, each row of the set keeps its own footnote.
 */
export function setAbsenceSaid(set: PublicSet): boolean {
  return set.lineup.some((line) => line.isHunter && line.role === "absent");
}

/**
 * The set's lineup lines, as its page shows them. An empty set that Hunter sat out says so in place
 * of its songs (`emptySetWords`), so his absent line is not said a second time.
 */
export function shownSetLineup(set: PublicSet): PublicLineupLine[] {
  if (!set.hunterSatOut || set.segments.length > 0) return set.lineup;
  return set.lineup.filter((line) => !(line.isHunter && line.role === "absent"));
}

/** The plain-text footnotes of one song, in a fixed order. */
export function songNotes(segment: PublicSegment): string[] {
  const out = [...extentNotes(segment), ...deliveryNotes(segment)];
  const played = segment.playedCertainty === "CONFIRMED" ? null : PLAYED[segment.playedCertainty];
  if (played) out.push(played);
  if (segment.cutAtStart) out.push("The recording starts after the song began.");
  if (segment.cutAtEnd) out.push("The recording stops before the song ended.");
  if (segment.hasGaps) out.push("The recording has a gap in this song.");
  return [...out, ...peopleNotes(segment)];
}

/**
 * A song's facts that were short words after its title, as notes of the Complete line (HSA-569:
 * the line holds titles only): "To the tune of …", then a doubt that it was played, in the
 * Verbose view's words. A note gets its full stop where it shows.
 */
function playNotes(segment: PublicSegment): string[] {
  const tune = asideOf(segment);
  // Known from memory is the title's italics, not a note.
  const played = ["CONFIRMED", "PROBABLE"].includes(segment.playedCertainty) ? undefined : PLAYED[segment.playedCertainty];
  return [...(tune ? [capitalFirst(tune)] : []), ...(played ? [played.replace(/\.$/, "")] : [])];
}

interface Builder {
  talk: StageTalkEntry[];
  talkWords: Map<number, string>;
  setLabel: string;
  setSatOut: boolean;
  /** The set's lineup line says Hunter was absent: its rows need no footnote. */
  setSaid: boolean;
}

/**
 * Whether a segment is on the set's line, so a talk can be named by it: not talk, and not a
 * fragment, which `setLine` moves into a note. A set of fragments only keeps them on the line.
 */
function onLine(segments: PublicSegment[]): (segment: PublicSegment) => boolean {
  const songs = segments.filter((segment) => !isTalk(segment));
  const fragmentsOnly = songs.every((segment) => segment.counting === "fragment");
  return (segment) => !isTalk(segment) && (fragmentsOnly || segment.counting !== "fragment");
}

/** The title of the nearest song on the line before or after a talk in its set, or null at the edge. */
function neighbourTitle(segments: PublicSegment[], from: number, step: 1 | -1, shown: (segment: PublicSegment) => boolean): string | null {
  for (let at = from + step; at >= 0 && at < segments.length; at += step) if (shown(segments[at])) return titleOf(segments[at]);
  return null;
}

/** The speakers are named only when someone other than Hunter speaks: his own talk stays a plain quote. */
function nameSpeakers(run: { segment: PublicSegment; line: TalkLine }[]): void {
  if (!run.some(({ segment }) => segment.deliveredBy !== null && !segment.deliveredByHunter)) return;
  for (const { segment, line } of run) {
    if (segment.deliveredBy === null) continue;
    line.speaker = { name: segment.deliveredByHunter ? "Hunter" : segment.deliveredBy, doubt: publicCertaintyWords(segment.deliveredByCertainty) };
  }
}

/** Who sang a fragment, for its line in an exchange: the named singers, else who delivered it, else Hunter unless he sat out. */
function fragmentNames(segment: PublicSegment, setSatOut: boolean): string[] {
  const { people } = singersOfItem(segment);
  if (people.length > 0) return people.flatMap((person) => (person.isHunter ? ["Hunter"] : person.name ? [person.name] : []));
  if (segment.deliveredByHunter) return ["Hunter"];
  if (segment.deliveredBy) return [`${segment.deliveredBy}${publicCertaintyNote(segment.deliveredByCertainty)}`];
  return segment.deliveredByHidden || setSatOut || segment.hunterSatOut ? [] : ["Hunter"];
}

/** A fragment as a line of an exchange: "Hunter sings a fragment of A", then the words when they are public. */
function fragmentLine(segment: PublicSegment, b: Builder): TalkLine {
  const words = b.talkWords.get(segment.id) ?? null;
  const named = segment.workTitle === null ? { title: segment.workIsHidden ? "a song whose title is not public" : "an unknown song" } : markedTitleOf(segment);
  const lead = talkFragmentLead(fragmentNames(segment, b.setSatOut), segment.delivery ?? segment.workDefaultDelivery);
  return { id: segment.id, speaker: null, text: words, isWords: words !== null, fragment: { lead, ...named, href: publicHref("Work", segment.workSlug) } };
}

/**
 * Adds the set's talk to the Stage talk section, in order. Talk that follows talk is one entry,
 * also across a fragment that is not on the line: the fragment is then a line of the exchange. A
 * song on the line ends the entry; an interview is always its own. A talk with no public words, no
 * summary and no interview title has nothing to show, so it is left out.
 */
function addTalk(segments: PublicSegment[], b: Builder): void {
  const shown = onLine(segments);
  const runs: { segment: PublicSegment; line: TalkLine }[][] = [];
  let open: { entry: StageTalkEntry; run: (typeof runs)[number] } | null = null;
  // The fragments since the last talk: lines of the exchange only when more talk follows.
  let heard: TalkLine[] = [];
  segments.forEach((segment, at) => {
    if (!isTalk(segment)) {
      if (shown(segment)) open = null;
      heard = open ? [...heard, fragmentLine(segment, b)] : [];
      return;
    }
    const words = b.talkWords.get(segment.id) ?? null;
    const text = words ?? segment.summary;
    if (text === null && segment.workTitle === null) return;
    const line: TalkLine = { id: segment.id, speaker: null, text, isWords: words !== null };
    if (open && segment.workTitle === null) {
      open.entry.lines.push(...heard, line);
      open.entry.flagged ||= segment.onShowPage;
      heard = [];
      open.run.push({ segment, line });
      return;
    }
    const entry: StageTalkEntry = {
      number: b.talk.length + 1,
      id: segment.id,
      lead: talkLead(neighbourTitle(segments, at, -1, shown), neighbourTitle(segments, at, 1, shown), b.setLabel),
      interview: segment.workTitle === null ? null : interviewNote(segment.workTitle),
      lines: [line],
      flagged: segment.onShowPage,
    };
    const run = [{ segment, line }];
    b.talk.push(entry);
    runs.push(run);
    open = segment.workTitle === null ? { entry, run } : null;
    heard = [];
  });
  runs.forEach(nameSpeakers);
}

/** A title of the line, as the Complete view shows it. */
function lineTitle(segment: PublicSegment, setSatOut: boolean): PlainTitle {
  return {
    id: segment.id,
    ...markedTitleOf(segment),
    href: publicHref("Work", segment.workSlug),
    singers: singersOfItem(segment),
    ...titleAbsence(segment, setSatOut),
  };
}

/**
 * The show has a setlist: at least one set holds a public segment. A show whose sets are all empty
 * has no setlist, the same as a show with no set (HSA-567).
 */
export function hasSetlist(sets: PublicSet[]): boolean {
  return sets.some((set) => set.segments.length > 0);
}

/**
 * What `buildShowSetlist` may leave out or add. A show card draws no stage talk (`stageTalk: false`,
 * HSA-601). The Complete view keeps only flagged talk where the flag applies (`talkFlag`, item 216;
 * `talkFlagApplies`). The show page gives the releases each segment is on (`releases`, item 213).
 */
export interface SetlistOptions {
  stageTalk?: boolean;
  talkFlag?: boolean;
  releases?: ReadonlyMap<number, readonly PublicRelease[]>;
}

/** The setlist of the Complete view and its stage talk, in show order. */
export function buildShowSetlist(
  sets: PublicSet[],
  talkWords: Map<number, string> = new Map(),
  quotes: ReadonlyMap<number, readonly SegmentQuote[]> = new Map(),
  options: SetlistOptions = {},
): ShowSetlist {
  const talk: StageTalkEntry[] = [];
  const whole = wholeShowReleases(sets, options.releases ?? new Map());
  // A song's own note names only the releases that do not hold the whole show.
  const releasesOf = (id: number) => (options.releases?.get(id) ?? []).filter((release) => !whole.some((held) => held.id === release.id));
  const out = sets.map((set): SetlistSet => {
    if (options.stageTalk !== false) addTalk(set.segments, { talk, talkWords, setLabel: set.label, setSatOut: set.hunterSatOut, setSaid: setAbsenceSaid(set) });
    return {
      id: set.id,
      label: set.label,
      band: set.band,
      notes: set.notes,
      lineup: shownSetLineup(set),
      incomplete: incompleteNote(set.incompleteReason),
      satOut: set.hunterSatOut,
      absenceSaid: setAbsenceSaid(set),
      line: setLine(set.segments, (segment) => lineTitle(segment, set.hunterSatOut), (segment) => songLineNotes(segment, quotes.get(segment.id) ?? [], releasesOf(segment.id))),
    };
  });
  const notes = numberNotes(out.map((set) => set.line));
  const shown = shownTalk(talk, options.talkFlag === true);
  return { sets: out, notes, allReleased: releaseLineNote(whole, allReleasedNote), talk: shown.entries, talkLeftOut: shown.leftOut };
}
