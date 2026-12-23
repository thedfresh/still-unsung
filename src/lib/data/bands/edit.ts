import { allOf, bandPageWhere } from "@/lib/data/visibility";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { readPanel } from "@/lib/data/records/panel";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { instrumentChoices } from "@/lib/data/records/instruments";
import { SHOW_ORDER_SELECT } from "@/lib/data/order/show-order";
import type { BandEditData, MemberRow } from "@/lib/bands/edit-types";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { bandThemeClass } from "@/lib/band-theme";
import { showsByBand } from "@/lib/data/counting";
import { sortByName } from "@/lib/order/names";
import { publicHref, showsListHref } from "@/lib/record-links";
import { citationRows, dateTextOf, storedRow } from "@/lib/records/panel-rows";
import { bandChecks } from "./checks";
import { bandRoleGroups } from "@/lib/data/people/role-groups";
import { hasPageText } from "@/lib/data/text/page-text";
import { bandKindLine, roleLine } from "@/lib/people/role-groups";

/**
 * Everything the band editor shows, with the `rev` of each row it may change. A fixed number of
 * queries, none per row. The members are the band's lineup entries, in the order stored. The
 * shared panel is read by `readPanel`. The checks (the strip, the shows outside the members'
 * dates, the members with no dates) are made once, by `bandChecks`.
 */

function readBand(db: PrismaClient, id: number) {
  return db.band.findUnique({
    where: { id },
    include: {
      entity: { select: PANEL_ENTITY_SELECT },
      members: { orderBy: { id: "asc" }, include: { person: { select: { name: true } }, instruments: { orderBy: { id: "asc" } } } },
      worksFor: { select: { title: true } },
    },
  });
}

type Band = NonNullable<Awaited<ReturnType<typeof readBand>>>;
type MemberCitations = Parameters<typeof citationRows>[0];

const memberRows = (members: Band["members"], cites: Map<number, MemberCitations>): MemberRow[] =>
  members.map((m) => ({
    ...storedRow("member", m),
    personId: m.personId,
    personLabel: m.person.name,
    date: dateTextOf(m),
    certainty: m.certainty,
    sings: m.sings,
    instruments: m.instruments.map((i) => ({ instrumentId: i.instrumentId, id: i.id })),
    citations: citationRows(cites.get(m.id) ?? []),
  }));

/** The stored band for the editor, or null when there is none. */
export async function getBandEditData(id: number, db: PrismaClient = getPrisma()): Promise<BandEditData | null> {
  const band = await readBand(db, id);
  if (!band) return null;
  const memberIds = band.members.map((m) => m.id);
  const [panel, instruments, citations, defaults, hunter, shows, counts, groups, hasPage] = await Promise.all([
    readPanel(db, id, "band"),
    instrumentChoices(db),
    // A member is its own record: its citations hang from its own entity.
    db.citation.findMany({ where: { entityId: { in: memberIds } }, orderBy: { id: "asc" }, include: { source: { select: { title: true, key: true } }, viaSource: { select: { title: true, key: true } }, contributor: { select: { name: true } } } }),
    db.personInstrument.findMany({ orderBy: { id: "asc" }, select: { personId: true, instrumentId: true } }),
    db.person.findUnique({ where: { key: HUNTER_KEY }, select: { id: true } }),
    // Every show of the band, private ones too: the editor checks the members against all of them.
    db.show.findMany({ where: { bandId: id }, select: SHOW_ORDER_SELECT }),
    // The counting module's show counts.
    showsByBand(db, "every"),
    // The list card's groups: the band's shows on the bands list's rule, then where else it appears (HSA-536).
    bandRoleGroups(db, id),
    // The admin links the public page only when it exists: a band that only shared a bill has none.
    db.band.count({ where: allOf(bandPageWhere(), { id }) }).then((n) => n > 0),
  ]);
  const roleGroups = groups ?? [];
  const cites = new Map<number, MemberCitations>();
  for (const c of citations) cites.set(c.entityId, [...(cites.get(c.entityId) ?? []), c]);
  const personInstruments: Record<number, number[]> = {};
  for (const row of defaults) personInstruments[row.personId] = [...(personInstruments[row.personId] ?? []), row.instrumentId];
  const hunterId = hunter?.id ?? null;
  const checks = bandChecks(
    shows,
    band.members.map((m) => ({ ...m, label: m.person.name })),
    { isHunterBand: band.isHunterBand, hunterId },
  );
  return {
    ...panel.data,
    id: band.id,
    rev: band.rev,
    name: band.name,
    publicHref: hasPage ? publicHref("Band", band.slug) : null,
    // The band's own colour: the filled header of its list card (HSA-527).
    theme: bandThemeClass(band),
    draft: {
      ...panel.draft,
      fields: { slug: band.slug ?? "", name: band.name, displayName: band.displayName ?? "", isHunterBand: band.isHunterBand, ...panelFieldsOf(band.entity) },
      members: memberRows(band.members, cites),
    },
    instrumentChoices: instruments,
    showsHref: showsListHref({ band: id }),
    showCount: counts.find((row) => row.bandId === id)?.total ?? 0,
    worksWrittenFor: sortByName(band.worksFor, (w) => w.title).map((w) => w.title),
    personInstruments,
    hunterId,
    roles: {
      kind: bandKindLine(band.isHunterBand),
      line: roleLine(roleGroups.find((group) => group.key === "shows") ?? null, hasPageText(band.entity.pageText)),
      groups: roleGroups,
    },
    shows: shows.map((s) => ({ id: s.id, dateYear: s.dateYear, dateMonth: s.dateMonth, dateDay: s.dateDay })),
    ...checks,
  };
}
