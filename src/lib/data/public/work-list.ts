import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { holdsName } from "@/lib/data/search/fold";
import type { SongListQuery } from "@/lib/validation/song-list";
import { pageSongRows } from "@/lib/works/song-list";
import { visibleWhere } from "@/lib/data/visibility";
import { listTitles, showLabelOf } from "@/lib/data/labels";
import { allWorkSummaries } from "@/lib/data/counting";
import { loadShowLabels } from "./work-plays";
import type { PublicSongList, PublicSongRow } from "./work-types";

/**
 * The song list (A3.1): every public work of a kind that counts as a song by default (song,
 * instrumental; item 94), with the times played, the first and the last show from the counting
 * module (`allWorkSummaries`). A fixed number of queries, whatever the number of works.
 *
 * The search matches the title and the other names switched on to show, folded (no case, accents
 * or punctuation). It never matches a match spelling here, so a result never reveals one. The sort
 * and the page run in code: the list is a few hundred works, and the name sort strips a leading
 * article, which no column holds (CONVENTIONS section 12, catalogue lists).
 */
export async function listPublicSongs(query: SongListQuery, db: PrismaClient = getPrisma()): Promise<PublicSongList> {
  const [works, stats] = await Promise.all([
    db.work.findMany({
      // Every public work, of any kind: a title is shared with any other public work.
      where: visibleWhere("work"),
      select: {
        id: true,
        title: true,
        slug: true,
        otherNames: true,
        shownOtherNames: true,
        traditional: true,
        workKind: { select: { tickedByDefault: true } },
        credits: {
          where: { ...visibleWhere("credit"), person: visibleWhere("person"), passageId: null, versionId: null },
          orderBy: [{ position: "asc" }, { id: "asc" }],
          select: { kind: true, role: { select: { name: true } }, person: { select: { name: true, lastName: true } } },
        },
      },
    }),
    allWorkSummaries(db),
  ]);
  const titles = listTitles(
    works.map((work) => ({
      id: work.id,
      title: work.title,
      traditional: work.traditional,
      credits: work.credits.map((credit) => ({ role: credit.role.name, kind: credit.kind, name: credit.person.name, lastName: credit.person.lastName })),
    })),
  );
  const matching = works.filter((work) => work.workKind.tickedByDefault && holdsName([work.title, ...work.shownOtherNames], query.q));
  const byWork = stats;
  const showIds = [...new Set(matching.flatMap((work) => {
    const row = byWork.get(work.id);
    return row ? [row.first, row.last] : [];
  }))];
  const labels = new Map((await loadShowLabels(db, showIds)).map((row) => [row.id, showLabelOf(row)]));
  const rows: PublicSongRow[] = matching.map((work) => {
    const row = byWork.get(work.id);
    return {
      id: work.id,
      title: titles.get(work.id) ?? work.title,
      slug: work.slug,
      plays: row?.timesPlayed ?? 0,
      first: row ? (labels.get(row.first) ?? null) : null,
      last: row ? (labels.get(row.last) ?? null) : null,
      firstPosition: row?.firstPosition ?? null,
      lastPosition: row?.lastPosition ?? null,
    };
  });
  return pageSongRows(rows, query);
}
