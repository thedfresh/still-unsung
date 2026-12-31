import { getCompleteSetlist } from "@/lib/data/public/show-complete";
import { getPublicShowGaps } from "@/lib/data/public/show-details";
import { splitJournalNotes } from "@/lib/shows/journal-notes";
import { buildShowStats } from "@/lib/shows/show-stats";
import type { PublicShow } from "@/lib/data/public/show-types";
import { getPublicWorkPerformancesInFull } from "@/lib/data/public/work-performances";
import type { PublicWorkPage } from "@/lib/data/public/work-types";
import { renderText } from "@/lib/data/text";
import { showCopy } from "@/lib/markdown/show-copy";
import { songCopy } from "@/lib/markdown/song-copy";
import type { ShowSetlist, TalkLine } from "@/lib/shows/setlist";
import type { LineNote } from "@/lib/shows/setlist-line";

/** The setlist with each markdown text resolved as the pages resolve it: a public record's wikilink is a link, any other is plain words. */
async function withResolvedText(setlist: ShowSetlist): Promise<ShowSetlist> {
  const note = async (one: LineNote): Promise<LineNote> => (one.markdown ? { ...one, text: await renderText(one.text) } : one);
  const line = async (one: TalkLine): Promise<TalkLine> => (one.text && !one.fragment ? { ...one, text: await renderText(one.text) } : one);
  return {
    ...setlist,
    sets: await Promise.all(setlist.sets.map(async (set) => ({ ...set, notes: await Promise.all(set.notes.map(async (n) => ({ ...n, body: await renderText(n.body) }))) }))),
    notes: await Promise.all(setlist.notes.map(note)),
    allReleased: setlist.allReleased && (await note(setlist.allReleased)),
    talk: await Promise.all(setlist.talk.map(async (entry) => ({ ...entry, lines: await Promise.all(entry.lines.map(line)) }))),
  };
}

/** The markdown copy of a public show, built from the data the Complete view reads (`getCompleteSetlist`). */
export async function getShowMarkdown(show: PublicShow, origin: string, accessed = new Date()): Promise<string> {
  const [{ setlist, releases }, gaps] = await Promise.all([getCompleteSetlist(show), getPublicShowGaps(show.id)]);
  // The page text and the notes the page's "About this show" prints; Hunter's journal entries are not under the site's license.
  const aboutSources = [...(show.pageText ? [show.pageText] : []), ...splitJournalNotes(show.notes).other.map((note) => note.body)];
  const aboutTexts = await Promise.all(aboutSources.map((source) => renderText(source)));
  return showCopy(show, await withResolvedText(setlist), releases.list, buildShowStats(setlist.sets, gaps), aboutTexts, origin, accessed);
}

/** The markdown copy of a public song, built from the data the song page reads. */
export async function getSongMarkdown(work: PublicWorkPage, origin: string, accessed = new Date()): Promise<string> {
  const plays = await getPublicWorkPerformancesInFull(work.id);
  const notes = await Promise.all(work.notes.map((note) => renderText(note.body)));
  return songCopy(work, plays, notes, origin, accessed);
}
