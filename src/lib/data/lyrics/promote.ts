import type { PrismaClient } from "@/generated/prisma/client";
import { saveBuiltEdits, type SaveResult } from "@/lib/data/changes/admin-save";
import type { Tx } from "@/lib/data/changes/rows";
import { promoteSource, promoteVariantsEdits } from "@/lib/data/compound/lyrics";
import { suggestedRecordingWords, UNNAMED_ROW_WORDS } from "@/lib/data/wording/promote";
import { recordingName } from "@/lib/data/wording/review";
import { getPrisma } from "@/lib/db";
import { rowHref } from "./editor";
import { planRows, type PromoteSource } from "@/lib/lyrics/promote";
import type { CitedRecording } from "@/lib/lyrics/promote-flow";
import type { CurrentUser, Role } from "@/lib/roles";
import type { PromoteVariantsInput } from "@/lib/validation/lyrics";

/**
 * The lyric page's promote flow (HSA-376): what step 2 reads of the ticked variants, from the
 * builder's own read (`promoteSource`), and the save, which calls the same builder as the MCP
 * `preview_action` `promote_variants`. One changeset, so one Undo reverses the whole promotion.
 */

/** The most recordings step 2 suggests: the input takes 50. */
const SUGGESTED_MOST = 50;

export interface PromotionForm {
  source: PromoteSource;
  /** The old version. */
  version: { id: number; name: string };
  /** The work's standard version now; null when it has none. */
  standard: { id: number; name: string } | null;
  /** By passage ID. */
  passageLabels: Record<string, string>;
  /** By variant ID. */
  variantNames: Record<string, string>;
  /** Each row that ticks a ticked variant, by segment ID: its line ("1981-03-14 · Test Band · set 1, row 2") and its link to the show editor. */
  rows: Record<string, { line: string; href: string }>;
  /** The recordings suggested for his words: one of each full row's show, cited at the row. */
  suggested: CitedRecording[];
}

const record = <T>(map: ReadonlyMap<number, T>): Record<string, T> => Object.fromEntries([...map].map(([key, value]) => [String(key), value]));

/** What step 2 reads; refused, in the builder's words, for variants of two versions or of a tune version. */
export async function promotionForm(variantIds: readonly number[], db: PrismaClient = getPrisma()): Promise<PromotionForm> {
  const tx = db as unknown as Tx;
  const ids = [...new Set(variantIds)];
  const read = await promoteSource(tx, ids);
  const full = planRows(read.source, ids).filter((row) => row.kind === "full");
  const showOf = (segmentId: number) => read.rowShows.get(segmentId) ?? 0;
  const [recordings, standard] = await Promise.all([
    db.recording.findMany({
      where: { showId: { in: [...new Set(full.map((row) => showOf(row.segmentId)))] } },
      orderBy: { id: "asc" },
      select: { id: true, showId: true, recordingType: { select: { name: true } } },
    }),
    read.standardId === null ? null : db.version.findUnique({ where: { id: read.standardId }, select: { id: true, name: true } }),
  ]);
  // One recording for each full row's show, the first by ID, cited at the row; a recording is cited once.
  const suggested: CitedRecording[] = [];
  for (const row of full) {
    const found = recordings.find((r) => r.showId === showOf(row.segmentId));
    if (!found || suggested.some((s) => s.recordingId === found.id) || suggested.length >= SUGGESTED_MOST) continue;
    const line = read.rowLines.get(row.segmentId) ?? "";
    suggested.push({ recordingId: found.id, place: read.rowPlaces.get(row.segmentId) ?? "", label: suggestedRecordingWords(line, recordingName(found.recordingType?.name ?? null), found.id) });
  }
  return {
    source: read.source,
    version: read.version,
    standard,
    passageLabels: record(read.passageLabels),
    variantNames: record(read.variantNames),
    rows: Object.fromEntries(read.source.rows.map((row) => [String(row.segmentId), { line: read.rowLines.get(row.segmentId) ?? UNNAMED_ROW_WORDS, href: rowHref({ showId: showOf(row.segmentId), segmentId: row.segmentId }) }])),
    suggested,
  };
}

/** Save the promotion through the shared save, as its own change. A refusal comes back as words for the page. */
export async function savePromotion(input: PromoteVariantsInput, getUser?: (roles: readonly Role[]) => Promise<CurrentUser>): Promise<SaveResult> {
  const { evidence, ...promotion } = input;
  return saveBuiltEdits(() => promoteVariantsEdits(getPrisma() as unknown as Tx, promotion), evidence, getUser);
}
