/**
 * Who the band's members are on a show's date, and what role a lineup entry plays. Pure rules on
 * plain facts (data-model item 84). The public show page and the show editor both call them.
 */
import { memberCovers, type LineupEntryFact, type LineupPlace } from "./lineup";

/** The band of a show or set, as these rules read it. */
export type BandOf = Pick<LineupPlace, "bandId" | "isHunterBand">;

/**
 * The band-level rows whose member dates cover the date, minus rows that say absent. Hunter is a
 * member of every show of his own bands (`memberCovers`). `factOf` reads a row as a fact.
 */
export function membersOn<R>(rows: readonly R[], factOf: (row: R) => LineupEntryFact, band: BandOf, date: LineupPlace["date"]): R[] {
  return rows.filter((row) => {
    const fact = factOf(row);
    return fact.bandId !== null && fact.bandId === band.bandId && !fact.absent && memberCovers(fact, { isHunterBand: band.isHunterBand, date });
  });
}

export type EntryRole = "member" | "guest" | "absent";

/**
 * Did Hunter sit out where these lineup lines apply: a set, or one segment (items 125, 153)? An
 * absent line for Hunter says so. The show page greys the rows; the counting module's own
 * Prisma rule keeps them out of every count.
 */
export function hunterSatOut(lines: readonly { isHunter?: boolean; role: EntryRole }[]): boolean {
  return lines.some((line) => line.isHunter === true && line.role === "absent");
}

/**
 * The role of an entry on a show, set or segment: absent; or a member or guest by the hand
 * override; or a member when the person is among the band's members, else a guest.
 */
export function entryRole(entry: { personId: number; absent: boolean; memberOverride: string | null }, memberIds: ReadonlySet<number>): EntryRole {
  if (entry.absent) return "absent";
  if (entry.memberOverride === "MEMBER") return "member";
  if (entry.memberOverride === "GUEST") return "guest";
  return memberIds.has(entry.personId) ? "member" : "guest";
}
