import { getPublicSegmentQuotes, getPublicTalkWords } from "@/lib/data/public/show-details";
import { getPublicShowReleases, type ShowReleases } from "@/lib/data/public/show-releases";
import type { PublicShow } from "@/lib/data/public/show-types";
import { buildShowSetlist, type ShowSetlist } from "@/lib/shows/setlist";
import { talkFlagApplies } from "@/lib/shows/stage-talk";

/** The setlist of the Complete view, and the releases that hold its songs. */
export interface CompleteSetlist {
  setlist: ShowSetlist;
  releases: ShowReleases;
}

/**
 * The reads and the build of the Complete view's setlist: the talk words, the quoted works and the
 * releases of the show, then the setlist with only the talk the flag shows (an interview shows all
 * of it). The show page and the show's markdown copy both call it, so they show the same lines.
 */
export async function getCompleteSetlist(show: PublicShow): Promise<CompleteSetlist> {
  const [talkWords, quotes, releases] = await Promise.all([getPublicTalkWords(show.sets), getPublicSegmentQuotes(show.sets), getPublicShowReleases(show.sets)]);
  const setlist = buildShowSetlist(show.sets, talkWords, quotes, { releases: releases.bySegment, talkFlag: talkFlagApplies(show.showType) });
  return { setlist, releases };
}
