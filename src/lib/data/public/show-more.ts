import { isHunterKey } from "@/lib/people/hunter";
import type { LineupEntryFact } from "@/lib/membership/lineup";
import { entryRole, membersOn, type BandOf } from "@/lib/membership/members";
import { mainPlaceNameOf, recordCard, showDateLine, showLabelOf } from "@/lib/data/labels";
import { singersForSegment, type ShowSingerContext } from "@/lib/data/membership/show-singers";
import type { CitationKindRow, LineupRow, MentionRow, WrittenAboutRow } from "./show-more-queries";
import { instrumentNames, memberInstruments } from "@/lib/membership/instruments";
import type { PublicSegmentRow } from "./show-queries";
import type { PublicCitationKind, PublicDateParts, PublicLineupLine, PublicMention, PublicSinger, PublicWrittenAbout } from "./show-types";
import { isPublicNote, isShown, publicName } from "@/lib/data/visibility";

function line(row: LineupRow, role: PublicLineupLine["role"], instruments?: string[]): PublicLineupLine {
  return {
    id: row.id,
    personId: row.personId,
    name: publicName(row.person) ?? "",
    personSlug: isShown(row.person) ? row.person.slug : null,
    isHunter: isHunterKey(row.person.key),
    instruments: instruments ?? row.instruments.map((item) => item.instrument.displayName),
    role,
    certainty: row.certainty,
  };
}

/** A lineup row as the membership rules read it. */
export function factOf(row: LineupRow): LineupEntryFact {
  const { dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay } = row;
  return {
    personId: row.personId,
    bandId: row.bandId,
    showId: row.showId,
    setId: row.setId,
    segmentId: row.segmentId,
    absent: row.absent,
    isHunter: isHunterKey(row.person.key),
    dateYear,
    dateMonth,
    dateDay,
    dateEndYear,
    dateEndMonth,
    dateEndDay,
  };
}

/** An exception entry (show, set or segment): absent, or a member or guest by the hand override or by the members. */
function exceptionLine(row: LineupRow, memberIds: Set<number>): PublicLineupLine {
  return line(row, entryRole(row, memberIds));
}

export interface ShowLineup {
  show: PublicLineupLine[];
  bySet: Map<number, PublicLineupLine[]>;
  bySegment: Map<number, PublicLineupLine[]>;
}

/** What `buildLineup` may leave out: a show card draws no lines of the show itself (`showLines: false`). */
export interface LineupOptions {
  showLines?: boolean;
}

/**
 * Who played (data-model item 84). The band's members on the show's date make the base; an entry
 * on the show marks a member absent, gives their instruments for the night, or adds a guest. Set
 * and segment entries are exceptions, listed where they apply. The show's lines are members
 * first, then guests, a member marked a guest by hand included (HSA-418). A member whose
 * membership names no instrument takes those recorded for them on the show, a set or a segment.
 */
export function buildLineup(rows: LineupRow[], date: PublicDateParts, showBand: BandOf, setBands: ReadonlyMap<number, BandOf> = new Map(), options: LineupOptions = {}): ShowLineup {
  const membersOf = (band: BandOf) => membersOn(rows, factOf, band, date);
  const members = membersOf(showBand);
  const memberIds = new Set(members.map((row) => row.personId));
  // A set with its own band takes its members from that band, not the show's.
  const setMembers = new Map<number, LineupRow[]>();
  for (const [setId, band] of setBands) if (band.bandId !== showBand.bandId) setMembers.set(setId, membersOf(band));
  const own = rows.filter((row) => row.showId !== null);
  const ownByPerson = new Map(own.map((row) => [row.personId, row]));
  // The instruments recorded for a person on this show, then its sets, then its segments. Membership rows (other periods, other bands) do not count.
  const defaultsOf = (personId: number): string[] => {
    const row = rows.find((one) => one.personId === personId);
    return row ? instrumentNames(row.person.defaultInstruments) : [];
  };
  const recorded = (personId: number): string[] => {
    const names = rows.filter((row) => row.personId === personId && !row.absent && (row.showId !== null || row.setId !== null || row.segmentId !== null)).sort((a, b) => Number(b.showId !== null) - Number(a.showId !== null) || Number(b.setId !== null) - Number(a.setId !== null)).flatMap((row) => row.instruments.map((item) => item.instrument.displayName));
    return [...new Set(names)];
  };
  // A member with no instruments takes those recorded on the show, then the musician's default instruments.
  const withFallback = (made: PublicLineupLine, personId: number): PublicLineupLine => {
    if (made.role !== "member" || made.instruments.length > 0) return made;
    return { ...made, instruments: memberInstruments(recorded(personId), defaultsOf(personId)) };
  };
  // A show card draws no show lines (`showLines: false`, HSA-601): only the sets' and the segments'.
  const showMembers = options.showLines === false ? [] : members;
  const show: PublicLineupLine[] = showMembers.map((member) => {
    const entry = ownByPerson.get(member.personId);
    if (!entry) return withFallback(line(member, "member"), member.personId);
    if (entry.absent) return line(entry, "absent", line(member, "member").instruments);
    const instruments = entry.instruments.length > 0 ? undefined : line(member, "member").instruments;
    return withFallback(line(entry, exceptionLine(entry, memberIds).role, instruments), member.personId);
  });
  if (options.showLines !== false) for (const entry of own) if (!memberIds.has(entry.personId)) show.push(exceptionLine(entry, memberIds));
  // Members and absent members first, then the guests, each in its own order.
  show.sort((a, b) => Number(a.role === "guest") - Number(b.role === "guest"));
  const group = (key: "setId" | "segmentId") => {
    const out = new Map<number, PublicLineupLine[]>();
    for (const row of rows) {
      const id = row[key];
      if (id === null) continue;
      const ids = key === "setId" && setMembers.has(id) ? new Set(setMembers.get(id)!.map((member) => member.personId)) : memberIds;
      out.set(id, [...(out.get(id) ?? []), exceptionLine(row, ids)]);
    }
    if (key === "setId") {
      for (const [setId, band] of setMembers) {
        const named = new Set(rows.filter((row) => row.setId === setId).map((row) => row.personId));
        const lines = [...new Map(band.map((member) => [member.personId, member])).values()].filter((member) => !named.has(member.personId)).map((member) => line(member, "member", memberInstruments(instrumentNames(member.instruments), recorded(member.personId), defaultsOf(member.personId))));
        out.set(setId, [...lines, ...(out.get(setId) ?? [])]);
      }
    }
    return out;
  };
  return { show, bySet: group("setId"), bySegment: group("segmentId") };
}

/**
 * The lead singers that the work's default singers give (`singersForSegment`), by segment ID. A
 * segment with a lead vocal entry of the whole row, or sung by Hunter alone, has none here. The name of a default singer comes
 * from the lineup rows: a singer who is in the lineup has an entry in them.
 */
export function singersOfShow(segments: PublicSegmentRow[], lineupRows: LineupRow[], context: Omit<ShowSingerContext, "lineup">): Map<number, PublicSinger[]> {
  const people = new Map(
    lineupRows.map((row) => [row.personId, { name: row.person.name, personSlug: isShown(row.person) ? row.person.slug : null, ...(isHunterKey(row.person.key) ? { isHunter: true } : {}) }]),
  );
  const full = { ...context, lineup: lineupRows.map(factOf) };
  const out = new Map<number, PublicSinger[]>();
  for (const segment of segments) {
    const work = isShown(segment.work) ? segment.work : null;
    // Only a work's default singers give a "default" answer: a work with none needs no rule run (HSA-622: a list of cards has thousands of segments).
    if (!work || work.defaultSingers.length === 0) continue;
    const found = singersForSegment(full, {
      id: segment.id,
      setId: segment.setId,
      workId: work?.id ?? null,
      delivery: segment.delivery,
      workDefaultDelivery: work?.defaultDelivery ?? null,
      defaultSingers: work?.defaultSingers.flatMap((singer) => (singer.personId === null ? [] : [singer.personId])) ?? [],
      vocals: segment.vocals,
    });
    if (found.source !== "default") continue;
    const named = found.people.flatMap((singer) => (singer.personId === null || !people.has(singer.personId) ? [] : [people.get(singer.personId)!]));
    // Hunter is the usual singer: the page does not name him alone (HSA-301). Beside another
    // default lead he is named too: "Lead vocals: Robert Hunter, Barry Melton" (HSA-459).
    out.set(segment.id, named.some((singer) => !singer.isHunter) ? named : []);
  }
  return out;
}

/** The kinds of each citation. A private source or recording counts as no source or recording. */
export function buildCitationKinds(rows: CitationKindRow[]): PublicCitationKind[] {
  return rows.flatMap((row) => {
    const sourceKind = isShown(row.source) ? (row.source.sourceKind?.name ?? "") : null;
    const recordingType = isShown(row.recording) ? (row.recording.recordingType?.name ?? "") : null;
    const hasContributor = row.contributorId !== null;
    // A citation whose only evidence is private says nothing on a public page.
    if (sourceKind === null && recordingType === null && !(hasContributor && !row.source && !row.recording)) return [];
    const sourceTitle = isShown(row.source) ? row.source.title : null;
    return [{ sourceKind, recordingType, hasContributor, sourceTitle, contributor: publicName(row.contributor) }];
  });
}

export function buildWrittenAbout(rows: WrittenAboutRow[]): PublicWrittenAbout[] {
  return rows.flatMap((row) =>
    row.from.source ? [{ id: row.id, title: row.from.source.title, kind: row.referenceKind.name, certainty: row.certainty }] : [],
  );
}

/** The record whose page text links here: its label and path by kind, or null when it has no name or no page. */
function pageTextMention(row: MentionRow): PublicMention | null {
  const from = row.fromEntity;
  if (!from) return null;
  const card = from.show
    ? recordCard("Show", { label: showDateLine(showLabelOf(from.show)), slug: from.show.slug })
    : from.work
      ? recordCard("Work", { label: from.work.title, slug: from.work.slug })
      : from.place
        ? recordCard("Place", { label: mainPlaceNameOf(from.place), slug: from.place.slug })
        : from.band
          ? recordCard("Band", { label: from.band.name, slug: from.band.slug })
          : from.person
            ? recordCard("Person", { label: from.person.name, slug: from.person.slug })
            : null;
  if (!card?.href) return null;
  return { key: `page-${from.id}`, label: card.label, showSlug: null, href: card.href };
}

/** One entry per guide page, per record whose page text links here, and per public show whose public note links here, with no repeats. */
export function buildMentions(rows: MentionRow[]): PublicMention[] {
  const out = new Map<string, PublicMention>();
  for (const row of rows) {
    if (isShown(row.fromGuidePage)) {
      out.set(`guide-${row.fromGuidePage.id}`, { key: `guide-${row.fromGuidePage.id}`, label: row.fromGuidePage.title, showSlug: null });
    }
    const page = pageTextMention(row);
    if (page) out.set(page.key, page);
    if (!isPublicNote(row.fromNote)) continue;
    for (const attachment of row.fromNote.attachments) {
      const show = attachment.entity.show;
      if (!show?.slug) continue;
      const label = showDateLine(showLabelOf(show));
      out.set(`show-${show.slug}`, { key: `show-${show.slug}`, label, showSlug: show.slug });
    }
  }
  return [...out.values()];
}
