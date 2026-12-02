import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { foldName } from "@/lib/fold-name";
import type { SongListQuery } from "@/lib/validation/song-list";
import { pageSongRows } from "@/lib/works/song-list";
import { PUBLIC_ENTITY } from "@/lib/data/visibility";
import { timesPlayed } from "@/lib/data/counting";
import { showLabelOf } from "./work-performances";
import { loadShowLabels } from "./work-plays";
import type { PublicSongList, PublicSongRow } from "./work-types";

/**
 * The song list (A3.1): every public work of a kind that counts as a song by default (song,
 * instrumental; item 94), with the times played, the first and the last show, from the counting
 * module (`timesPlayed`). Four queries, whatever the number of works: the works, the counts (two),
 * and the labels of the first and last shows.
 *
 * The search matches the title and the other names switched on to show, folded (no case, accents
 * or punctuation). It never matches a match spelling here, so a result never reveals one. The sort
 * and the page run in code: the list is a few hundred works, and the name sort strips a leading
 * article, which no column holds (CONVENTIONS section 12, catalogue lists).
 */
export async function listPublicSongs(query: SongListQuery, db: PrismaClient = getPrisma()): Promise<PublicSongList> {
  const [works, stats] = await Promise.all([
    db.work.findMany({
      where: { ...PUBLIC_ENTITY, workKind: { tickedByDefault: true } },
      select: { id: true, title: true, slug: true, otherNames: true, shownOtherNames: true },
    }),
    timesPlayed(db),
  ]);
  const needle = foldName(query.q);
  const matching = works.filter((work) => {
    if (!needle) return true;
    const shown = new Set(work.shownOtherNames);
    const names = [work.title, ...work.otherNames.filter((name) => shown.has(name))];
    return names.some((name) => foldName(name).includes(needle));
  });
  const showIds = [...new Set(matching.flatMap((work) => {
    const row = stats.get(work.id);
    return row ? [row.firstShowId, row.lastShowId] : [];
  }))];
  const labels = new Map((await loadShowLabels(db, showIds)).map((row) => [row.id, showLabelOf(row)]));
  const rows: PublicSongRow[] = matching.map((work) => {
    const row = stats.get(work.id);
    return {
      id: work.id,
      title: work.title,
      slug: work.slug,
      plays: row?.plays ?? 0,
      first: row ? (labels.get(row.firstShowId) ?? null) : null,
      last: row ? (labels.get(row.lastShowId) ?? null) : null,
      firstOrdinal: row?.firstOrdinal ?? null,
      lastOrdinal: row?.lastOrdinal ?? null,
    };
  });
  return pageSongRows(rows, query);
}
