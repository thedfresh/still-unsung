import type { PrismaClient } from "@/generated/prisma/client";
import { externalAddress } from "@/lib/external-address";
import { addLink, type LinkHolder, type LinkMap } from "@/lib/link-check/collect";
import { loadShowCredits } from "@/lib/data/public/show-credits-queries";
import { buildSourcesBox, sourcesBoxAddresses } from "@/lib/shows/sources-box";
import { allOf, PUBLIC_NOTE, visibleEntityOfKindWhere, visibleWhere } from "@/lib/data/visibility";

/**
 * Every outside link that the public site shows (HSA-657), each with the records that hold it.
 * The one answer to "what does the link check ask for": the check and the admin list both read it.
 * Five places hold an outside link that a public page shows:
 *   1. a verified ID in an outside system (`ExternalId`, through its link system's template);
 *   2. a source's own web address and its license address (`Source`);
 *   3. a web address in a public note (`Backlink.url` from a note);
 *   4. a web address in a guide page or in the page text of a record (`Backlink.url`).
 *   5. a web address that the Sources box of a public show links (a citation's place, a GDSets page).
 * A record that is not public holds no link. The check changes no link.
 */

type Db = PrismaClient;

/** A link and one record that may hold it, before the record's visibility is known. */
interface Candidate {
  url: string | null;
  holder: LinkHolder;
}

/** The candidates whose record is public: one small query for each kind of record. */
async function onPublicRecords(db: Db, candidates: Candidate[]): Promise<Candidate[]> {
  const idsOf = new Map<string, Set<number>>();
  for (const { holder } of candidates) idsOf.set(holder.kind, (idsOf.get(holder.kind) ?? new Set<number>()).add(holder.entityId));
  const visible = new Set<number>();
  for (const [kind, ids] of idsOf) {
    const rows = await db.entity.findMany({ where: { AND: [{ id: { in: [...ids] } }, visibleEntityOfKindWhere(kind)] }, select: { id: true } });
    for (const row of rows) visible.add(row.id);
  }
  return candidates.filter(({ holder }) => visible.has(holder.entityId));
}

export async function collectLinks(db: Db): Promise<LinkMap> {
  const map: LinkMap = new Map();
  const candidates: Candidate[] = [];

  // 1. Verified IDs. The public pages show the active ones only.
  const ids = await db.externalId.findMany({
    where: { isActive: true, linkSystem: { urlTemplate: { not: null } } },
    select: { entityId: true, value: true, entity: { select: { kind: true } }, linkSystem: { select: { urlTemplate: true } } },
  });
  for (const row of ids) candidates.push({ url: externalAddress(row.linkSystem.urlTemplate, row.value), holder: { entityId: row.entityId, kind: row.entity.kind } });

  // 2. A source's own addresses.
  const sources = await db.source.findMany({
    where: allOf(visibleWhere("source"), { OR: [{ sourceUrl: { not: null } }, { licenseUrl: { not: null } }] }),
    select: { id: true, sourceUrl: true, licenseUrl: true },
  });
  for (const row of sources) {
    addLink(map, row.sourceUrl, { entityId: row.id, kind: "SOURCE" });
    addLink(map, row.licenseUrl, { entityId: row.id, kind: "SOURCE" });
  }

  // 3 and 4. Addresses in texts. A note counts through the public records it is attached to.
  const [inNotes, inPages, inPageTexts] = [
    await db.backlink.findMany({
      where: { url: { not: null }, fromNote: PUBLIC_NOTE },
      select: { url: true, fromNote: { select: { attachments: { select: { entityId: true, entity: { select: { kind: true } } } } } } },
    }),
    await db.backlink.findMany({ where: { url: { not: null }, fromGuidePage: visibleWhere("guidePage") }, select: { url: true, fromGuidePageId: true } }),
    await db.backlink.findMany({ where: { url: { not: null }, fromEntityId: { not: null } }, select: { url: true, fromEntityId: true, fromEntity: { select: { kind: true } } } }),
  ];
  for (const row of inNotes) for (const held of row.fromNote?.attachments ?? []) candidates.push({ url: row.url, holder: { entityId: held.entityId, kind: held.entity.kind } });
  for (const row of inPages) if (row.fromGuidePageId !== null) addLink(map, row.url, { entityId: row.fromGuidePageId, kind: "GUIDE_PAGE" });
  for (const row of inPageTexts) if (row.fromEntityId !== null && row.fromEntity) candidates.push({ url: row.url, holder: { entityId: row.fromEntityId, kind: row.fromEntity.kind } });
  for (const { url, holder } of await onPublicRecords(db, candidates)) addLink(map, url, holder);

  // 5. The addresses that the Sources box of a public show links: a citation's place, a via source's
  // page, and the GDSets page of a private image. The holder is the show, and the box's own rule
  // decides (`sourcesBoxAddresses`), so a private source is never named. The flags give the box all
  // its lines: a link in a line the page leaves out may be asked for once too often, never missed.
  const shows = await db.show.findMany({ where: allOf(visibleWhere("show"), { entity: { citations: { some: {} } } }), select: { id: true } });
  for (const show of shows) {
    const lines = buildSourcesBox(await loadShowCredits(db, show.id), { hasTime: true, hasSetlist: true, recordings: [] });
    for (const address of sourcesBoxAddresses(lines)) addLink(map, address, { entityId: show.id, kind: "SHOW" });
  }
  return map;
}
