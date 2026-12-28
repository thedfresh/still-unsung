import type { PrismaClient } from "@/generated/prisma/client";
import type { LinkHolder } from "@/lib/link-check/collect";
import { OUTCOME_ORDER, RUNS_TO_BREAK, type LinkOutcomeName } from "@/lib/link-check/outcome";
import { holderView, showHolderName, uniqueHolders, type BrokenLink, type HolderView, type LinkReport } from "@/lib/link-check/report";
import { shortDate } from "@/lib/data/wording";
import { collectLinks } from "./collect";

/** Name the records that hold a link. */
async function describeHolders(db: PrismaClient, holders: LinkHolder[]): Promise<Map<string, HolderView>> {
  const ids = (kind: string) => holders.filter((holder) => holder.kind === kind).map((holder) => holder.entityId);
  const [works, people, bands, sources, guides, places, recordings, sets, segments] = await Promise.all([
    db.work.findMany({ where: { id: { in: ids("WORK") } }, select: { id: true, title: true } }),
    db.person.findMany({ where: { id: { in: ids("PERSON") } }, select: { id: true, name: true } }),
    db.band.findMany({ where: { id: { in: ids("BAND") } }, select: { id: true, name: true } }),
    db.source.findMany({ where: { id: { in: ids("SOURCE") } }, select: { id: true, title: true } }),
    db.guidePage.findMany({ where: { id: { in: ids("GUIDE_PAGE") } }, select: { id: true, title: true } }),
    db.place.findMany({ where: { id: { in: ids("PLACE") } }, select: { id: true, mainName: { select: { name: true } } } }),
    db.recording.findMany({ where: { id: { in: ids("RECORDING") } }, select: { id: true, showId: true } }),
    db.set.findMany({ where: { id: { in: ids("SET") } }, select: { id: true, showId: true } }),
    db.segment.findMany({ where: { id: { in: ids("SEGMENT") } }, select: { id: true, set: { select: { showId: true } } } }),
  ]);
  // The show of each holder that belongs to one, named by its date and label.
  const showOf = new Map<string, number>();
  for (const row of recordings) showOf.set(`RECORDING:${row.id}`, row.showId);
  for (const row of sets) showOf.set(`SET:${row.id}`, row.showId);
  for (const row of segments) showOf.set(`SEGMENT:${row.id}`, row.set.showId);
  for (const holder of holders) if (holder.kind === "SHOW") showOf.set(`SHOW:${holder.entityId}`, holder.entityId);
  const showIds = [...new Set(showOf.values())];
  const shows = await db.show.findMany({
    where: { id: { in: showIds } },
    select: { id: true, dateYear: true, dateMonth: true, dateDay: true, dateAsWritten: true, timeLabel: true },
  });
  const showNames = new Map(shows.map((row) => [row.id, { id: row.id, name: showHolderName(shortDate(row), row.timeLabel) }]));
  const names = new Map<string, string>();
  for (const row of works) names.set(`WORK:${row.id}`, row.title);
  for (const row of people) names.set(`PERSON:${row.id}`, row.name);
  for (const row of bands) names.set(`BAND:${row.id}`, row.name);
  for (const row of sources) names.set(`SOURCE:${row.id}`, row.title);
  for (const row of guides) names.set(`GUIDE_PAGE:${row.id}`, row.title);
  for (const row of places) if (row.mainName) names.set(`PLACE:${row.id}`, row.mainName.name);
  return new Map(
    holders.map((holder) => {
      const key = `${holder.kind}:${holder.entityId}`;
      const showId = showOf.get(key);
      return [key, holderView(holder.kind, holder.entityId, names.get(key), showId === undefined ? undefined : showNames.get(showId))];
    }),
  );
}

/**
 * The links that failed in at least two runs in a row, grouped by what went wrong (the surest
 * breaks first), each with the records that hold it now. A link that no page shows any more is
 * not listed, even before the next run drops its row. Admin pages only: it names private records too.
 */
export async function buildLinkReport(db: PrismaClient): Promise<LinkReport> {
  const [rows, links, total, newest, skippedRows] = await Promise.all([
    db.linkCheck.findMany({ where: { failedRuns: { gte: RUNS_TO_BREAK }, outcome: { in: [...OUTCOME_ORDER] } }, orderBy: { url: "asc" } }),
    collectLinks(db),
    db.linkCheck.count(),
    db.linkCheck.aggregate({ _max: { checkedAt: true } }),
    db.linkCheck.findMany({ where: { outcome: "SKIPPED" }, select: { url: true } }),
  ]);
  const shown = rows.filter((row) => links.has(row.url));
  const views = await describeHolders(db, shown.flatMap((row) => links.get(row.url) ?? []));
  const rank = (outcome: LinkOutcomeName) => OUTCOME_ORDER.indexOf(outcome);
  // `rows` are in address order already, and the sort keeps it inside a group.
  const broken = shown
    .map((row): BrokenLink => ({
      url: row.url,
      outcome: row.outcome,
      httpStatus: row.httpStatus,
      movedTo: row.movedTo,
      failedRuns: row.failedRuns,
      firstFailedAt: row.firstFailedAt,
      checkedAt: row.checkedAt,
      holders: uniqueHolders((links.get(row.url) ?? []).map((holder) => views.get(`${holder.kind}:${holder.entityId}`) as HolderView)),
    }))
    .sort((a, b) => rank(a.outcome) - rank(b.outcome));
  // Count the skipped addresses that a page still shows, as the broken ones are counted.
  const skipped = skippedRows.filter((row) => links.has(row.url)).length;
  return { broken, checked: total, skipped, lastRunAt: newest._max.checkedAt };
}
