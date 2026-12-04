import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { readPanel } from "@/lib/data/records/panel";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { instrumentChoices } from "@/lib/data/records/instruments";
import type { BandEditData, MemberRow } from "@/lib/bands/edit-types";
import { sortByName } from "@/lib/order/names";
import { showsListHref } from "@/lib/record-links";
import { dateTextOf, storedRow } from "@/lib/records/panel-rows";

/**
 * Everything the band editor shows, with the `rev` of each row it may change. A fixed number of
 * queries, none per row. The members are the band's lineup entries, in the order stored. The
 * shared panel is read by `readPanel`.
 */

function readBand(db: PrismaClient, id: number) {
  return db.band.findUnique({
    where: { id },
    include: {
      entity: { select: PANEL_ENTITY_SELECT },
      members: { orderBy: { id: "asc" }, include: { person: { select: { name: true } }, instruments: { orderBy: { id: "asc" } } } },
      worksFor: { select: { title: true } },
      _count: { select: { shows: true } },
    },
  });
}

type Band = NonNullable<Awaited<ReturnType<typeof readBand>>>;

const memberRows = (members: Band["members"]): MemberRow[] =>
  members.map((m) => ({
    ...storedRow("member", m),
    personId: m.personId,
    personLabel: m.person.name,
    date: dateTextOf(m),
    certainty: m.certainty,
    sings: m.sings,
    instruments: m.instruments.map((i) => ({ instrumentId: i.instrumentId, id: i.id })),
  }));

/** The stored band for the editor, or null when there is none. */
export async function getBandEditData(id: number, db: PrismaClient = getPrisma()): Promise<BandEditData | null> {
  const band = await readBand(db, id);
  if (!band) return null;
  const [panel, instruments] = await Promise.all([readPanel(db, id, "band"), instrumentChoices(db)]);
  return {
    ...panel.data,
    id: band.id,
    rev: band.rev,
    name: band.name,
    draft: {
      ...panel.draft,
      fields: { name: band.name, displayName: band.displayName ?? "", isHunterBand: band.isHunterBand, ...panelFieldsOf(band.entity) },
      members: memberRows(band.members),
    },
    instrumentChoices: instruments,
    showsHref: showsListHref({ band: id }),
    showCount: band._count.shows,
    worksWrittenFor: sortByName(band.worksFor, (w) => w.title).map((w) => w.title),
  };
}
