import { getCompleteSetlist } from "@/lib/data/public/show-complete";
import type { PublicShow } from "@/lib/data/public/show-types";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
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
  const { setlist, releases } = await getCompleteSetlist(show);
  return showCopy(show, await withResolvedText(setlist), releases.list, origin, accessed);
}

/** The markdown copy of a public song, built from the data the song page reads. */
export async function getSongMarkdown(work: PublicWorkPage, origin: string, accessed = new Date()): Promise<string> {
  const plays = await getPublicWorkPerformances(work.id);
  const notes = await Promise.all(work.notes.map((note) => renderText(note.body)));
  return songCopy(work, plays, notes, origin, accessed);
}
