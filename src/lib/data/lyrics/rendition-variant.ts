import type { PrismaClient } from "@/generated/prisma/client";
import { word } from "@/lib/changes/draft-change";
import { saveAdminChanges, type SaveResult } from "@/lib/data/changes/admin-save";
import type { Tx } from "@/lib/data/changes/rows";
import { convertSource, renditionToVariantEdits } from "@/lib/data/compound/lyrics";
import { rowFactsOf, rowLine } from "@/lib/data/labels/row-line";
import { PASSAGE_CHANGE_OPTIONS } from "@/lib/data/wording/passages";
import { BROKEN_LINKS_WORDS, brokenLinkWords, renditionVariantRefusal } from "@/lib/data/wording/rendition-variant";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { convertDescription, existingLosses, variantsForRendition } from "@/lib/lyrics/rendition-variant";
import type { CurrentUser, Role } from "@/lib/roles";
import type { RenditionVariantInput } from "@/lib/validation/lyrics";

/**
 * The lyric page's "Make a variant" form (HSA-374): what it shows of a rendition, filled in from
 * the builder's own read (`convertSource`), and the save, which calls the same builder as the MCP
 * `preview_action` `rendition_to_variant`. One changeset, so one Undo brings the rendition back.
 */

export interface RenditionVariantForm {
  renditionId: number;
  /** "1981-03-14 · Test Band · set 1, row 2". */
  row: string;
  /** The new variant's description: the rendition's, with its "which time". */
  description: string;
  /** Which time of its passage the rendition names (1 for the first); null when none. */
  time: number | null;
  /** The facts that go to the variant, in words, in the form's order; a fact not known is left out. */
  facts: Array<{ label: string; value: string }>;
  /** How many citations, notes and mentions move to the variant. */
  moves: { citations: number; notes: number; mentions: number };
  /** The row's words version; null when it names none. */
  rowVersion: { id: number; name: string } | null;
  /** The words versions of the row's work, when the row names none. */
  versionChoices: Array<{ id: number; name: string }>;
  /** The existing variants that change the same passage, of the row's words version or of each choice. */
  instead: Array<{ id: number; name: string; versionId: number; /** Why it cannot be used, in words (what the rendition would lose); null when it can. */ refusal: string | null }>;
  /** The texts that link to the rendition and break when it goes, in words; empty when none. */
  brokenLinks: { intro: string; items: string[] };
}

/** What the form reads of a rendition; null when it does not exist. A fixed number of queries. */
export async function renditionVariantForm(renditionId: number, db: PrismaClient = getPrisma()): Promise<RenditionVariantForm | null> {
  const tx = db as unknown as Tx;
  let source;
  try {
    source = await convertSource(tx, renditionId, {});
  } catch (err) {
    if (err instanceof AppError && err.code === "not_found") return null;
    throw err;
  }
  const { rendition, row } = source;
  const [facts, names, versions, links] = await Promise.all([
    rowFactsOf(tx, [row.id]),
    db.rendition.findUniqueOrThrow({ where: { id: renditionId }, select: { passage: { select: { label: true } }, firstKnownFrom: { select: { name: true } }, firstKnownFromBand: { select: { name: true } }, origin: { select: { name: true } } } }),
    row.workId === null
      ? []
      : db.version.findMany({
          where: { workId: row.workId, versionOf: "WORDS", ...(row.wordsVersion ? { id: row.wordsVersion.id } : {}) },
          orderBy: { id: "asc" },
          select: { id: true, name: true, variants: { orderBy: { id: "asc" }, select: { id: true, name: true, versionId: true, passages: { select: { passageId: true, wording: true, change: true } } } } },
        }),
    db.backlink.findMany({
      where: { toEntityId: renditionId },
      orderBy: { id: "asc" },
      select: { fromNote: { select: { id: true } }, fromGuidePage: { select: { slug: true } }, fromEntity: { select: { id: true, kind: true } } },
    }),
  ]);
  const variants = versions.flatMap((version) => version.variants.map((v) => ({ id: v.id, name: v.name, versionId: v.versionId, passageIds: v.passages.map((p) => p.passageId), passages: v.passages })));
  const change = rendition.change === null ? null : (PASSAGE_CHANGE_OPTIONS.find(([value]) => value === rendition.change)?.[1] ?? null);
  const firstKnown = names.firstKnownFrom?.name ?? names.firstKnownFromBand?.name ?? null;
  const shown: Array<[string, string | null]> = [
    ["Passage", names.passage?.label ?? null],
    ["How", change],
    ["Words as sung (private)", rendition.wording],
    ["First known from", firstKnown],
    ["Origin", names.origin ? `${names.origin.name} (${word(rendition.originCertainty)?.toLowerCase()})` : null],
  ];
  return {
    renditionId,
    row: facts[0] ? rowLine(facts[0], "place") : `segment ${row.id}`,
    description: convertDescription(source, {}),
    time: rendition.time,
    facts: shown.flatMap(([label, value]) => (value === null || value === "" ? [] : [{ label, value }])),
    moves: { citations: source.citations.length, notes: source.attachments.length, mentions: source.references.length },
    rowVersion: row.wordsVersion ? { id: row.wordsVersion.id, name: row.wordsVersion.name } : null,
    versionChoices: row.wordsVersion ? [] : versions.map((v) => ({ id: v.id, name: v.name })),
    instead: variantsForRendition(rendition.passageId, variants).map(({ id, name, versionId, passages }) => {
      const lost = existingLosses(rendition, passages);
      return { id, name, versionId, refusal: lost.length === 0 ? null : renditionVariantRefusal.existingLoses(name, lost) };
    }),
    brokenLinks: {
      intro: BROKEN_LINKS_WORDS,
      items: links.map((link) => brokenLinkWords(link.fromNote ? { kind: "note" } : link.fromGuidePage ? { kind: "guide", slug: link.fromGuidePage.slug } : { kind: "record", recordKind: link.fromEntity?.kind ?? "record", id: link.fromEntity?.id ?? 0 })),
    },
  };
}

/** Save the conversion through the shared save. A refusal comes back as words for the form. */
export async function convertRendition(input: RenditionVariantInput, getUser?: (roles: readonly Role[]) => Promise<CurrentUser>): Promise<SaveResult> {
  const { renditionId, evidence, ...choice } = input;
  try {
    const edits = await renditionToVariantEdits(getPrisma() as unknown as Tx, renditionId, choice);
    return await saveAdminChanges({ edits, evidence }, getUser);
  } catch (err) {
    if (err instanceof AppError && (err.code === "invalid_input" || err.code === "not_found")) return { status: "blocked", messages: err.message.split("\n") };
    throw err;
  }
}
