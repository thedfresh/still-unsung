import type { PrismaClient } from "@/generated/prisma/client";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { membersOn } from "@/lib/membership/members";
import type { LineupEntryFact } from "@/lib/membership/lineup";
import { isHunterKey } from "@/lib/people/hunter";
import type { EditChoice, EditLineupBand, EditLineupEntry, EditLineupMember } from "@/lib/shows/edit-types";
import { JOIN } from "./review-queries";

interface Date3 {
  dateYear: number | null;
  dateMonth: number | null;
  dateDay: number | null;
}

/** A band of the show or of one of its sets. */
export interface LineupBandRow {
  id: number;
  name: string;
  isHunterBand: boolean;
}

/** The lineup the editor shows: the exception entries of the show and of each set, and the members of each band. */
export interface ReadLineups {
  show: EditLineupEntry[];
  bySet: Map<number, EditLineupEntry[]>;
  bySegment: Map<number, EditLineupEntry[]>;
  bands: EditLineupBand[];
}

/**
 * Read the lineup of a show in one query: the band members and the show- and set-level entries
 * come together, with their instruments and each person's default instruments. The members of
 * each band on the show's date come from `membersOn`, the rule the public show page uses.
 */
export async function readLineups(
  db: PrismaClient,
  show: { id: number; date: Date3; bands: LineupBandRow[] },
  setIds: number[],
  instruments: EditChoice[],
  segmentIds: number[] = [],
): Promise<ReadLineups> {
  const bandIds = show.bands.map((band) => band.id);
  const rows = await db.lineupEntry.findMany({
    ...JOIN,
    where: { OR: [{ bandId: { in: bandIds } }, { showId: show.id }, { setId: { in: setIds } }, { segmentId: { in: segmentIds } }] },
    orderBy: { id: "asc" },
    select: {
      id: true,
      rev: true,
      bandId: true,
      showId: true,
      setId: true,
      segmentId: true,
      personId: true,
      absent: true,
      memberOverride: true,
      sings: true,
      certainty: true,
      dateYear: true,
      dateMonth: true,
      dateDay: true,
      dateEndYear: true,
      dateEndMonth: true,
      dateEndDay: true,
      person: { select: { name: true, key: true, defaultInstruments: { orderBy: { id: "asc" }, select: { instrumentId: true } } } },
      instruments: { orderBy: { id: "asc" }, select: { id: true, instrumentId: true } },
      entity: { select: PANEL_ENTITY_SELECT },
    },
  });
  type Row = (typeof rows)[number];
  const label = new Map(instruments.map((item) => [item.id, item.label]));
  const factOf = (row: Row): LineupEntryFact => ({ ...row, isHunter: isHunterKey(row.person.key) });
  const entryOf = (row: Row): EditLineupEntry => ({
    id: row.id,
    rev: row.rev,
    personId: row.personId,
    personName: row.person.name,
    absent: row.absent,
    memberOverride: row.memberOverride,
    sings: row.sings,
    certainty: row.certainty,
    instruments: row.instruments.map((item) => ({ instrumentId: item.instrumentId, id: item.id })),
    // The entry's own page text and public mark (HSA-358), for its record footer.
    ...panelFieldsOf(row.entity),
  });
  const names = (ids: number[]) => [...new Set(ids)].flatMap((id) => label.get(id) ?? []);
  const memberOf = (group: Row[]): EditLineupMember => {
    const ownIds = [...new Set(group.flatMap((row) => row.instruments.map((item) => item.instrumentId)))];
    const instrumentIds = ownIds.length > 0 ? ownIds : [...new Set(group[0].person.defaultInstruments.map((item) => item.instrumentId))];
    return { personId: group[0].personId, name: group[0].person.name, instruments: names(instrumentIds), instrumentIds };
  };
  const bands = show.bands.map((band): EditLineupBand => {
    const covering = membersOn(rows, factOf, { bandId: band.id, isHunterBand: band.isHunterBand }, show.date);
    const byPerson = new Map<number, Row[]>();
    for (const row of covering) byPerson.set(row.personId, [...(byPerson.get(row.personId) ?? []), row]);
    return { id: band.id, label: band.name, members: [...byPerson.values()].map(memberOf) };
  });
  const bySet = new Map<number, EditLineupEntry[]>();
  for (const row of rows) if (row.setId !== null) bySet.set(row.setId, [...(bySet.get(row.setId) ?? []), entryOf(row)]);
  const bySegment = new Map<number, EditLineupEntry[]>();
  for (const row of rows) if (row.segmentId !== null) bySegment.set(row.segmentId, [...(bySegment.get(row.segmentId) ?? []), entryOf(row)]);
  return { show: rows.filter((row) => row.showId !== null).map(entryOf), bySet, bySegment, bands };
}
