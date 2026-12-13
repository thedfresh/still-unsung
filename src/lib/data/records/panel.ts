import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL } from "@/lib/content-access";
import { CITATION_ASPECTS, type PanelKind } from "@/lib/records/panel-aspects";
import type { PanelData, PanelDraft } from "@/lib/records/edit-types";
import { CHANGE_ITEM_SELECT, changeLinesOf } from "./change-lines";
import { byPosition, choices } from "./choices";
import { readRecordPanels } from "./record-panels";

/**
 * What the shared panel of every record editor reads, for one record (`id` is its `entities` ID):
 * the page text and public mark (the record's `entities` row), the notes, citations, outside IDs
 * and references, the lists to pick from, and the read-only facts (old addresses, backlinks,
 * past changes). A fixed number of queries, none per row.
 */

const TABLE_OF: Record<PanelKind, string> = { work: MODEL.models.Work.table, person: MODEL.models.Person.table, band: MODEL.models.Band.table, place: MODEL.models.Place.table, source: MODEL.models.Source.table };

/** The most recent changes a panel lists for one record. */
export const CHANGES_SHOWN = 20;

export { byPosition, choices };

/** The one record's key in the read of its panel. */
const KEY = "record";

function readFacts(db: PrismaClient, id: number, kind: PanelKind) {
  return Promise.all([
    db.address.findMany({ where: { entityId: id }, orderBy: { path: "asc" }, select: { path: true } }),
    db.backlink.findMany({ where: { toEntityId: id }, orderBy: { id: "asc" }, select: { fromNote: { select: { body: true } }, fromGuidePage: { select: { title: true } } } }),
    db.changesetItem.findMany({
      where: { tableName: TABLE_OF[kind], recordId: id, changeset: { status: "APPLIED" } },
      orderBy: { changesetId: "desc" },
      take: CHANGES_SHOWN,
      select: CHANGE_ITEM_SELECT,
    }),
  ]);
}

/** The panel's rows (without its two fields, which come from the record) and its data. */
export async function readPanel(db: PrismaClient, id: number, kind: PanelKind): Promise<{ draft: Omit<PanelDraft, "fields">; data: PanelData }> {
  // The notes, mentions, citations and outside IDs are read as the show editor reads them, so one set of controls edits both (HSA-454).
  const [systems, read, [addresses, backlinks, items]] = await Promise.all([db.linkSystem.findMany(byPosition), readRecordPanels(db, new Map([[id, KEY]]), []), readFacts(db, id, kind)]);
  const { notes, mentions, citations, externalIds } = read.panels[KEY];
  return {
    draft: { notes, citations, externalIds: externalIds ?? [], references: mentions },
    data: {
      linkSystems: choices(systems),
      referenceKinds: read.referenceKinds,
      // A removed mention takes the citations of its own record (`ref-<id>`): the review counts them.
      mentionCitations: Object.fromEntries(mentions.map((m) => [m.key, read.panels[m.key]?.citations.length ?? 0])),
      aspects: CITATION_ASPECTS[kind],
      oldAddresses: addresses.map((a) => a.path),
      backlinks: backlinks.map((b) => (b.fromGuidePage ? `Guide page: ${b.fromGuidePage.title}` : `Note: ${(b.fromNote?.body ?? "").slice(0, 80)}`)),
      changes: changeLinesOf(items, CHANGES_SHOWN).get(id) ?? [],
    },
  };
}
