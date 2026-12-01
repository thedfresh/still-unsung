import { publicDate } from "@/lib/shows/public-words";
import type { CitationKindRow, LineupRow, MentionRow, WrittenAboutRow } from "./show-more-queries";
import type { PublicCitationKind, PublicDateParts, PublicLineupLine, PublicMention, PublicWrittenAbout } from "./show-types";
import { publicName } from "./visibility";

type DateKeyParts = { year: number | null; month: number | null; day: number | null };

/** A date as one number. A missing month or day takes `fill`: 0 for the start of a range, 99 for its end. */
function dateKey(parts: DateKeyParts, fill: number): number | null {
  if (parts.year === null) return null;
  return parts.year * 10000 + (parts.month ?? fill) * 100 + (parts.day ?? fill);
}

/**
 * True when a band member's dates cover the show's date. A partial date covers its whole month
 * or year, an open end runs on, and a show with no known year matches every member.
 */
export function memberCovers(member: LineupRow, show: PublicDateParts): boolean {
  const showFrom = dateKey({ year: show.dateYear, month: show.dateMonth, day: show.dateDay }, 0);
  const showTo = dateKey({ year: show.dateYear, month: show.dateMonth, day: show.dateDay }, 99);
  if (showFrom === null || showTo === null) return true;
  const from = dateKey({ year: member.dateYear, month: member.dateMonth, day: member.dateDay }, 0) ?? -Infinity;
  const to = dateKey({ year: member.dateEndYear, month: member.dateEndMonth, day: member.dateEndDay }, 99) ?? Infinity;
  return showFrom <= to && showTo >= from;
}

function line(row: LineupRow, role: PublicLineupLine["role"], instruments?: string[]): PublicLineupLine {
  return {
    id: row.id,
    name: publicName(row.person) ?? "",
    personSlug: row.person.entity.isPublic ? row.person.slug : null,
    instruments: instruments ?? row.instruments.map((item) => item.instrument.displayName),
    role,
    certainty: row.certainty,
  };
}

/** An exception entry (show, set or segment): absent, or a member or guest by the hand override or by the members. */
function exceptionLine(row: LineupRow, memberIds: Set<number>): PublicLineupLine {
  if (row.absent) return line(row, "absent");
  const override = row.memberOverride === "MEMBER" ? "member" : row.memberOverride === "GUEST" ? "guest" : null;
  return line(row, override ?? (memberIds.has(row.personId) ? "member" : "guest"));
}

export interface ShowLineup {
  show: PublicLineupLine[];
  fromBand: boolean;
  bySet: Map<number, PublicLineupLine[]>;
  bySegment: Map<number, PublicLineupLine[]>;
}

/**
 * Who played (data-model item 84). The band's members on the show's date make the base; an entry
 * on the show marks a member absent, gives their instruments for the night, or adds a guest. Set
 * and segment entries are exceptions, listed where they apply.
 */
export function buildLineup(rows: LineupRow[], date: PublicDateParts): ShowLineup {
  const members = rows.filter((row) => row.bandId !== null && !row.absent && memberCovers(row, date));
  const memberIds = new Set(members.map((row) => row.personId));
  const own = rows.filter((row) => row.showId !== null);
  const ownByPerson = new Map(own.map((row) => [row.personId, row]));
  const show: PublicLineupLine[] = members.map((member) => {
    const entry = ownByPerson.get(member.personId);
    if (!entry) return line(member, "member");
    if (entry.absent) return line(entry, "absent", line(member, "member").instruments);
    const instruments = entry.instruments.length > 0 ? undefined : line(member, "member").instruments;
    return line(entry, exceptionLine(entry, memberIds).role, instruments);
  });
  for (const entry of own) if (!memberIds.has(entry.personId)) show.push(exceptionLine(entry, memberIds));
  const group = (key: "setId" | "segmentId") => {
    const out = new Map<number, PublicLineupLine[]>();
    for (const row of rows) {
      const id = row[key];
      if (id !== null) out.set(id, [...(out.get(id) ?? []), exceptionLine(row, memberIds)]);
    }
    return out;
  };
  return { show, fromBand: own.length === 0 && members.length > 0, bySet: group("setId"), bySegment: group("segmentId") };
}

/** The kinds of each citation. A private source or recording counts as no source or recording. */
export function buildCitationKinds(rows: CitationKindRow[]): PublicCitationKind[] {
  return rows.flatMap((row) => {
    const sourceKind = row.source && row.source.entity.isPublic ? (row.source.sourceKind?.name ?? "") : null;
    const recordingType = row.recording && row.recording.entity.isPublic ? (row.recording.recordingType?.name ?? "") : null;
    const hasContributor = row.contributorId !== null;
    // A citation whose only evidence is private says nothing on a public page.
    if (sourceKind === null && recordingType === null && !(hasContributor && !row.source && !row.recording)) return [];
    return [{ sourceKind, recordingType, hasContributor }];
  });
}

export function buildWrittenAbout(rows: WrittenAboutRow[]): PublicWrittenAbout[] {
  return rows.flatMap((row) =>
    row.from.source ? [{ id: row.id, title: row.from.source.title, kind: row.referenceKind.name, certainty: row.certainty }] : [],
  );
}

/** One entry per guide page and per public show whose public note links here, with no repeats. */
export function buildMentions(rows: MentionRow[]): PublicMention[] {
  const out = new Map<string, PublicMention>();
  for (const row of rows) {
    if (row.fromGuidePage?.entity.isPublic) {
      out.set(`guide-${row.fromGuidePage.id}`, { key: `guide-${row.fromGuidePage.id}`, label: row.fromGuidePage.title, showSlug: null });
    }
    if (!row.fromNote?.isPublic) continue;
    for (const attachment of row.fromNote.attachments) {
      const show = attachment.entity.show;
      if (!show?.slug) continue;
      const place = publicName(show.placeName);
      const label = `${publicDate(show).text}${place ? `, ${place}` : ""}`;
      out.set(`show-${show.slug}`, { key: `show-${show.slug}`, label, showSlug: show.slug });
    }
  }
  return [...out.values()];
}
