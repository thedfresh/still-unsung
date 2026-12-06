import { rowFactsOf, rowLine, rowLinesOf } from "../labels/row-line.ts";
import { passageUses } from "../lyrics/uses.ts";
import { passageInUseHead, passageLabelClashWords, variantInUseHead, versionInUseWords } from "../wording/passages.ts";
import type { Written } from "./save-scope.ts";
import { idsIn, type Check, type RuleDb, type Scope, type Violation } from "./types.ts";

/**
 * The lyrics rules (HSA-367): 28 to 32. A row (a segment) ticks only variants of its own words
 * version; a variant keeps its version while rows tick it; a rendition has a description; the
 * passages of a version's places and of a variant belong to the version's work; a passage that a
 * row uses is not deleted. Rows are named by `rowLine`, so the reader finds them in the editor.
 */

/** A Prisma `where` that keeps rows matching any of the conditions; none for the whole database. */
function anyOf(scope: Scope, conditions: Array<[field: string, ids: number[] | "all"]>): Record<string, unknown> {
  if (scope === "all") return {};
  return { OR: conditions.map(([field, ids]) => (ids === "all" ? {} : { [field]: { in: ids } })) };
}

/** Each segment's row line ("1981-03-14 · Test Band · set 1, row 2"), by segment ID. */
async function placeLines(db: RuleDb, segmentIds: readonly number[]): Promise<Map<number, string>> {
  return new Map((await rowFactsOf(db, segmentIds)).map((facts) => [facts.segmentId, rowLine(facts, "place")]));
}

/** What rule 28 reads of a segment: its words version and its ticks (the tick's ID, its variant). */
const TICKS = { id: true, wordsVersionId: true, variants: { select: { id: true, variant: { select: { id: true, name: true, versionId: true } } } } } as const;

/**
 * Rule 28: a row ticks only variants of its words version (item 60). A row whose words version
 * is not determined ticks none. Runs on the rows the save wrote, their ticks, and the rows that
 * tick a variant the save wrote (a variant that changed version).
 */
export const variantTicks: Check = async (db, scope) => {
  const segments = await db.segment.findMany({
    where: { variants: { some: {} }, ...anyOf(scope, [["id", idsIn(scope, "Segment")]]) },
    select: TICKS,
  });
  if (scope !== "all") {
    const variantIds = idsIn(scope, "Variant");
    if (variantIds !== "all" && variantIds.length > 0) {
      const known = new Set(segments.map((s) => s.id));
      const more = await db.segment.findMany({
        where: { variants: { some: { variantId: { in: variantIds } } } },
        select: TICKS,
      });
      segments.push(...more.filter((s) => !known.has(s.id)));
    }
  }
  const broken = segments.flatMap((s) => s.variants.filter((tick) => tick.variant.versionId !== s.wordsVersionId).map((tick) => ({ s, tick })));
  if (broken.length === 0) return [];
  const lines = await placeLines(db, broken.map(({ s }) => s.id));
  // One violation per tick, on the tick's own record: an undo that restores the segment must not hide a tick added later.
  return broken.map(({ s, tick }): Violation => {
    const why = s.wordsVersionId === null ? "its words version is not determined, so it ticks no variant" : "a row ticks only variants of its own words version";
    return { rule: 28, record: `SegmentVariant ${tick.id}`, message: `Segment ${s.id} (${lines.get(s.id)}) ticks the variant "${tick.variant.name}", but ${why}. Untick it or change the words version.` };
  });
};

/**
 * Rule 29: a variant changes version only while no row ticks it. Runs after every edit of the
 * call, so a call can untick the rows first. The refusal lists each row on its own line.
 */
export async function variantMoves(db: RuleDb, items: readonly Written[]): Promise<Violation[]> {
  const moved = items.filter((item) => item.type === "Variant" && item.op === "update" && item.before?.versionId !== item.after?.versionId);
  const out: Violation[] = [];
  for (const item of moved) {
    const ticks = await db.segmentVariant.findMany({ where: { variantId: item.id }, select: { segmentId: true } });
    if (ticks.length === 0) continue;
    const lines = await rowLinesOf(db, ticks.map((tick) => tick.segmentId), "place");
    const rows = lines.length === 1 ? "1 row ticks it" : `${lines.length} rows tick it`;
    out.push({ rule: 29, record: `Variant ${item.id}`, message: `Variant ${item.id} cannot move to another version: ${rows}.\n${lines.join("\n")}\nUntick it on those rows first.` });
  }
  return out;
}

/** Rule 30 (item 60): a rendition says in words what changed. The save trims it; a blank is none. */
export const renditionDescription: Check = async (db, scope) => {
  const renditions = await db.rendition.findMany({
    where: { ...anyOf(scope, [["id", idsIn(scope, "Rendition")]]) },
    select: { id: true, segmentId: true, description: true },
  });
  const blank = renditions.filter((rendition) => (rendition.description ?? "").trim() === "");
  if (blank.length === 0) return [];
  const lines = await placeLines(db, blank.map((rendition) => rendition.segmentId));
  return blank.map((rendition) => ({
    rule: 30,
    record: `Rendition ${rendition.id}`,
    message: `Rendition ${rendition.id} (${lines.get(rendition.segmentId)}) has no description. Say in a few words what changed.`,
  }));
};

/**
 * Rule 31: the passage at a place of a version, and a passage a variant changes, belong to the
 * version's work. Runs on the places and variant passages the save wrote, and on those of a
 * version, variant or passage it wrote (one that moved to another work or version).
 */
export const passageWork: Check = async (db, scope) => {
  const [versionIds, variantIds, passageIds] = [idsIn(scope, "Version"), idsIn(scope, "Variant"), idsIn(scope, "Passage")];
  const places = await db.versionPassage.findMany({
    where: anyOf(scope, [["id", idsIn(scope, "VersionPassage")], ["versionId", versionIds], ["passageId", passageIds]]),
    select: { id: true, versionId: true, position: true, passageId: true, version: { select: { workId: true } }, passage: { select: { workId: true } } },
  });
  const own = anyOf(scope, [["id", idsIn(scope, "VariantPassage")], ["variantId", variantIds], ["passageId", passageIds]]);
  const changes = await db.variantPassage.findMany({
    // A version that moved to another work: the passages of its variants are checked too.
    where: versionIds === "all" ? own : { OR: [own, { variant: { versionId: { in: versionIds } } }] },
    select: { id: true, variantId: true, passageId: true, variant: { select: { version: { select: { workId: true } } } }, passage: { select: { workId: true } } },
  });
  const out: Violation[] = [];
  for (const place of places) {
    if (place.passage.workId === place.version.workId) continue;
    out.push({ rule: 31, record: `VersionPassage ${place.id}`, message: `Version ${place.versionId}, place ${place.position}: passage ${place.passageId} belongs to another work. Choose a passage of the version's own work.` });
  }
  for (const change of changes) {
    if (change.passage.workId === change.variant.version.workId) continue;
    out.push({ rule: 31, record: `VariantPassage ${change.id}`, message: `Variant ${change.variantId} changes passage ${change.passageId}, which belongs to another work. Choose a passage of its version's own work.` });
  }
  return out;
};

/**
 * Rule 32: a passage that a row uses (item 79; `ROW_USES` of the lyrics module: a portion entry,
 * a rendition, a singer's scope, an appearance of a motif) is not deleted. The places of versions
 * and the passages of variants do not block: a delete with parts takes them. The rows are those
 * `passageUses` finds, the same read as the agent's `lyric_uses` (HSA-368), each as
 * "1981-03-14 · Test Band · Test Song", in show order.
 */
export async function rowsUsingPassage(db: RuleDb, passageId: number): Promise<string[]> {
  return rowLinesOf(db, (await passageUses(db, [passageId])).map((use) => use.segmentId), "song");
}

/** Rule 32's refusal: the passage (`name`), then each row that uses it on its own line. */
export function passageInUseRefusal(name: string, rows: readonly string[]): string {
  return `${passageInUseHead(name, rows.length)}\n${rows.join("\n")}\nTake it off those rows first, in the same call.`;
}

/**
 * The rows that tick a variant (HSA-371), each as "1981-03-14 · Test Band · set 1, row 2", in show
 * order. A tick is not a part of the variant: a delete of the variant waits until no row ticks it.
 */
export async function rowsTickingVariant(db: RuleDb, variantId: number): Promise<string[]> {
  const ticks = await db.segmentVariant.findMany({ where: { variantId }, select: { segmentId: true } });
  return rowLinesOf(db, ticks.map((tick) => tick.segmentId), "place");
}

/** The refusal to delete a variant that rows tick (HSA-371): the variant (`name`), then each row on its own line. */
export function variantInUseRefusal(name: string, rows: readonly string[]): string {
  return `${variantInUseHead(name, rows.length)}\n${rows.join("\n")}\nUntick it on those rows first, in the same call.`;
}

/**
 * Rule 33 (HSA-369): a version that a row, a place or a variant uses cannot be deleted, on every
 * path. A delete with parts takes places and variants along, so the save refuses it here, before
 * it expands, unless the version's work is deleted in the same save (`workIds`). The words are
 * the editor's reason: `versionInUseWords`. Null when the delete may go on.
 */
export async function versionInUseRefusal(db: RuleDb, versionId: number, workIds: ReadonlySet<number>): Promise<string | null> {
  const version = await db.version.findUnique({ where: { id: versionId }, select: { name: true, workId: true } });
  if (!version || workIds.has(version.workId)) return null;
  const [rows, places, variants] = await Promise.all([
    db.segment.count({ where: { OR: [{ wordsVersionId: versionId }, { tuneVersionId: versionId }] } }),
    db.versionPassage.count({ where: { versionId } }),
    db.variant.count({ where: { versionId } }),
  ]);
  const why = versionInUseWords({ rows, places, variants });
  return why === null ? null : `Version ${versionId} "${version.name}": ${why}`;
}

/**
 * Rule 34 (HSA-370): the passages of one work have distinct labels, compared trimmed and
 * ignoring case. Runs on the works of the passages the save wrote, so every path (the lyric page,
 * the generic MCP edits, `relabel_passages`) meets it. The refusal is `passageLabelClashWords`.
 */
export const passageLabels: Check = async (db, scope) => {
  const ids = idsIn(scope, "Passage");
  if (Array.isArray(ids) && ids.length === 0) return [];
  const touched = ids === "all" ? null : await db.passage.findMany({ where: { id: { in: ids } }, select: { workId: true } });
  const passages = await db.passage.findMany({
    where: touched === null ? {} : { workId: { in: [...new Set(touched.map((passage) => passage.workId))] } },
    select: { id: true, workId: true, label: true },
    orderBy: { id: "asc" },
  });
  const out: Violation[] = [];
  const seen = new Map<string, { id: number; label: string }>();
  for (const passage of passages) {
    const key = `${passage.workId}:${passage.label.trim().toLowerCase()}`;
    const first = seen.get(key);
    if (!first) {
      seen.set(key, passage);
      continue;
    }
    out.push({ rule: 34, record: `Passage ${passage.id}`, message: passageLabelClashWords(passage.label.trim()) });
  }
  return out;
};
