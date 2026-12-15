import type { PrismaClient } from "@/generated/prisma/client";
import { rowFactsOf, rowLine } from "@/lib/data/labels/row-line";
import { agentRow, lyricUses, passageUses, type AgentRow, type LyricUse, type LyricUseType } from "@/lib/data/lyrics/uses";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { usedAtWords } from "@/lib/data/wording";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";

/**
 * `lyricUses` on the app's client, for the MCP `lyric_uses` (the uses module takes a client: the
 * save rules run it under Node). An ID with no record of that type is not found, never "no rows".
 */
export async function readLyricUses(type: LyricUseType, id: number, db: PrismaClient = getPrisma()): Promise<LyricUse[]> {
  const uses = await lyricUses(type, id, db);
  if (uses === null) throw new AppError("not_found", `No ${type} has the ID ${id}.`);
  return uses;
}

/**
 * HSA-368: a work's whole lyric state in one read, for the agent's `get_lyrics`: the work, its
 * versions (every field, the book the words are taken from, the citation counts by aspect, what
 * each is based on, its places in order and its variants with the rows that tick them), its
 * passages with where each is used, and the renditions of its rows by show date. Every record
 * comes with its `id` and `rev`. Private wording is included, as in every MCP read. A fixed number
 * of queries, whatever the size of the work.
 */

const PERSON = { select: { id: true, name: true } } as const;
const BAND = { select: { id: true, name: true } } as const;

const VERSION_INCLUDE = {
  wordsSource: { select: { id: true, title: true } },
  evidenceKind: { select: { id: true, name: true } },
  firstKnownFrom: PERSON,
  firstKnownFromBand: BAND,
  changedBy: PERSON,
  entity: { select: { ...PANEL_ENTITY_SELECT, citations: { select: { aspect: true } } } },
  basedOn: { orderBy: { id: "asc" }, select: { id: true, rev: true, basedOnId: true, basedOn: { select: { name: true, displayName: true } } } },
  passages: { orderBy: { position: "asc" }, select: { id: true, rev: true, position: true, passageId: true, passage: { select: { label: true } }, wording: true, startsStanza: true, entity: { select: PANEL_ENTITY_SELECT } } },
  variants: {
    orderBy: { id: "asc" },
    include: {
      // The variant's page text and public mark (HSA-371): the public lists the variant, never its words.
      entity: { select: PANEL_ENTITY_SELECT },
      firstKnownFrom: PERSON,
      firstKnownFromBand: BAND,
      origin: PERSON,
      passages: { orderBy: { id: "asc" }, select: { id: true, rev: true, passageId: true, passage: { select: { label: true } }, change: true, wording: true } },
      segments: { orderBy: { id: "asc" }, select: { id: true, rev: true, segmentId: true } },
    },
  },
} as const;

const PASSAGE_SELECT = {
  id: true,
  rev: true,
  kind: true,
  label: true,
  role: true,
  motifKey: true,
  description: true,
  searchWords: true,
  entity: { select: PANEL_ENTITY_SELECT },
  _count: { select: { inVersions: true, inVariants: true, renditions: true, vocalScopes: true, credits: true } },
} as const;

/** A citation with no aspect cites the whole record. */
const WHOLE_RECORD = "WHOLE_RECORD";

/** The count of a record's citations for each aspect. */
function countByAspect(citations: ReadonlyArray<{ aspect: string | null }>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { aspect } of citations) counts[aspect ?? WHOLE_RECORD] = (counts[aspect ?? WHOLE_RECORD] ?? 0) + 1;
  return counts;
}

/** A row that ticks a variant, with the tick's `id` and `rev`: an untick is a delete of the tick. */
export type VariantUse = AgentRow & { tickId: number; tickRev: number };

/** A work's lyric state, or null when the work does not exist. */
export async function getLyricsData(workId: number, db: PrismaClient = getPrisma()) {
  const work = await db.work.findUnique({
    relationLoadStrategy: "join",
    where: { id: workId },
    select: {
      id: true,
      rev: true,
      title: true,
      displayVersionId: true,
      lyricsGroomed: true,
      versions: { orderBy: { id: "asc" }, include: VERSION_INCLUDE },
      passages: { orderBy: { id: "asc" }, select: PASSAGE_SELECT },
    },
  });
  if (!work) return null;
  const uses = await passageUses(db, work.passages.map((passage) => passage.id));
  // The renditions of the work's rows: a row of the work, a row that takes its words from a version of it, or a rendition of one of its passages.
  const renditions = await db.rendition.findMany({
    relationLoadStrategy: "join",
    where: { OR: [{ segment: { workId } }, { segment: { wordsVersion: { workId } } }, { passage: { workId } }] },
    orderBy: { id: "asc" },
    include: { passage: { select: { label: true } }, segment: { select: { workId: true } }, firstKnownFrom: PERSON, firstKnownFromBand: BAND, origin: PERSON },
  });
  const ticks = work.versions.flatMap((version) => version.variants.flatMap((variant) => variant.segments));
  // Every row the read names, in one pass, in show order: the rows that tick a variant, the rows of the renditions and the rows that use a passage.
  const facts = await rowFactsOf(db, [...ticks.map((tick) => tick.segmentId), ...renditions.map((rendition) => rendition.segmentId), ...uses.map((use) => use.segmentId)]);
  const rows = new Map(facts.map((row, index) => [row.segmentId, { row: agentRow(row), songLine: rowLine(row, "song"), index }] as const));
  const inShowOrder = (a: { segmentId: number }, b: { segmentId: number }) => (rows.get(a.segmentId)?.index ?? 0) - (rows.get(b.segmentId)?.index ?? 0);

  const rowsOfPassage = new Map<number, Set<number>>();
  for (const use of uses) rowsOfPassage.set(use.passageId, (rowsOfPassage.get(use.passageId) ?? new Set()).add(use.segmentId));

  const usedAtOf = (ticked: ReadonlyArray<{ id: number; rev: number; segmentId: number }>): VariantUse[] =>
    [...ticked].sort(inShowOrder).flatMap((tick) => {
      const found = rows.get(tick.segmentId);
      return found ? [{ ...found.row, tickId: tick.id, tickRev: tick.rev }] : [];
    });

  return {
    work: { id: work.id, rev: work.rev, title: work.title, displayVersionId: work.displayVersionId, lyricsGroomed: work.lyricsGroomed },
    versions: work.versions.map(({ entity, basedOn, passages, variants, ...version }) => ({
      ...version,
      // The version's public mark and page text, as every editor reads them.
      ...panelFieldsOf(entity),
      citationCounts: countByAspect(entity.citations),
      basedOn: basedOn.map((basis) => ({ id: basis.id, rev: basis.rev, basedOnId: basis.basedOnId, basedOnName: basis.basedOn.displayName || basis.basedOn.name })),
      places: passages.map(({ passage, entity: placeEntity, ...place }) => ({ ...place, passage: passage.label, ...panelFieldsOf(placeEntity) })),
      variants: variants.map(({ segments, passages: changes, entity: variantEntity, ...variant }) => {
        const usedAt = usedAtOf(segments);
        return {
          ...variant,
          ...panelFieldsOf(variantEntity),
          passages: changes.map(({ passage, ...change }) => ({ ...change, passage: passage.label })),
          usedAt,
          usedAtWords: usedAtWords(new Set(usedAt.map((use) => use.showId)).size),
        };
      }),
    })),
    passages: work.passages.map(({ _count, entity, ...passage }) => ({
      ...passage,
      ...panelFieldsOf(entity),
      // The rows that use it (HSA-370), in show order, each with the record that links it and its line by song (rule 32's words).
      rows: uses
        .filter((use) => use.passageId === passage.id)
        .sort(inShowOrder)
        .flatMap((use) => {
          const found = rows.get(use.segmentId);
          return found ? [{ ...found.row, through: use.link.type, songLine: found.songLine }] : [];
        }),
      used: {
        places: _count.inVersions,
        variants: _count.inVariants,
        rows: rowsOfPassage.get(passage.id)?.size ?? 0,
        renditions: _count.renditions,
        singers: _count.vocalScopes,
        credits: _count.credits,
      },
    })),
    renditions: [...renditions].sort(inShowOrder).flatMap(({ passage, segment, ...rendition }) => {
      const found = rows.get(rendition.segmentId);
      // `ownRow`: the row is one of this work's own segments, not another song's that uses its words (HSA-541).
      return found ? [{ ...rendition, passage: passage?.label ?? null, row: found.row, ownRow: segment.workId === workId }] : [];
    }),
  };
}

export type LyricsData = NonNullable<Awaited<ReturnType<typeof getLyricsData>>>;
