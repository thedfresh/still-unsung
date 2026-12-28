import type { PrismaClient } from "@/generated/prisma/client";
import { Asker, realOutside, type Outside } from "@/lib/link-check/ask";
import { count, nextRow, type RunCounts } from "@/lib/link-check/run";
import { collectLinks } from "./collect";

type Db = PrismaClient;

/**
 * One run of the link check (HSA-657): ask for every outside link the public site shows, and
 * record what each answer was. It changes no link and no record of the archive: it writes
 * `LinkCheck` rows only, and drops the rows of addresses that no page shows any more.
 * Each answer is stored when it arrives, so a run that stops keeps what it found.
 */
export async function runLinkCheck(db: Db, outside: Outside = realOutside): Promise<RunCounts> {
  const urls = [...(await collectLinks(db)).keys()];
  const before = new Map((await db.linkCheck.findMany()).map((row) => [row.url, row]));
  const counts: RunCounts = { asked: 0, failed: 0, skipped: 0, dropped: 0, deferred: 0 };

  const asker = new Asker(outside);
  await asker.checkAll(urls, async (url, verdict) => {
    const data = nextRow(before.get(url), verdict, new Date(outside.now()));
    await db.linkCheck.upsert({ where: { url }, create: { url, ...data }, update: data });
    count(counts, verdict);
  });
  counts.deferred = asker.deferred;

  const shown = new Set(urls);
  const gone = [...before.keys()].filter((url) => !shown.has(url));
  if (gone.length > 0) counts.dropped = (await db.linkCheck.deleteMany({ where: { url: { in: gone } } })).count;
  return counts;
}
