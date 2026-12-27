import type { PrismaClient } from "@/generated/prisma/client";
import { externalAddress } from "@/lib/external-address";
import { addLink, type LinkMap } from "@/lib/link-check/collect";
import { loadShowCredits } from "@/lib/data/public/show-credits-queries";
import { buildSourcesBox, sourcesBoxAddresses } from "@/lib/shows/sources-box";
import { allOf, PUBLIC_NOTE, visibleEntityWhere, visibleWhere } from "@/lib/data/visibility";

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

export async function collectLinks(db: Db): Promise<LinkMap> {
  const map: LinkMap = new Map();

  // 1. Verified IDs. The public pages show the active ones only.
  const ids = await db.externalId.findMany({
    where: { isActive: true, linkSystem: { urlTemplate: { not: null } }, entity: visibleEntityWhere() },
    select: { entityId: true, value: true, entity: { select: { kind: true } }, linkSystem: { select: { urlTemplate: true } } },
  });
  for (const row of ids) addLink(map, externalAddress(row.linkSystem.urlTemplate, row.value), { entityId: row.entityId, kind: row.entity.kind });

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
  const visibleEntity = visibleEntityWhere();
  const backlinks = await db.backlink.findMany({
    where: {
      url: { not: null },
      OR: [
        { fromNote: { ...PUBLIC_NOTE, attachments: { some: { entity: visibleEntity } } } },
        { fromGuidePage: visibleWhere("guidePage") },
        { fromEntity: visibleEntity },
      ],
    },
    select: {
      url: true,
      fromGuidePageId: true,
      fromEntityId: true,
      fromEntity: { select: { kind: true } },
      fromNote: { select: { attachments: { where: { entity: visibleEntity }, select: { entityId: true, entity: { select: { kind: true } } } } } },
    },
  });
  for (const row of backlinks) {
    if (row.fromGuidePageId !== null) addLink(map, row.url, { entityId: row.fromGuidePageId, kind: "GUIDE_PAGE" });
    else if (row.fromEntityId !== null && row.fromEntity) addLink(map, row.url, { entityId: row.fromEntityId, kind: row.fromEntity.kind });
    else for (const held of row.fromNote?.attachments ?? []) addLink(map, row.url, { entityId: held.entityId, kind: held.entity.kind });
  }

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
