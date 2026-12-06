/**
 * What a band's members cover, as pure rules (HSA-247). A member covers a show by `memberCovers`
 * (Hunter covers every show of his own bands). Three questions use it: which shows no member
 * covers, how many shows a change of member dates touches, and which members have no dates. The
 * band editor's data module and its review both call these, so each count is made once.
 * Pure: no database, no React.
 */
import type { DateRangeParts } from "@/lib/people/appearances";
import { memberCovers } from "./lineup";

/** A show of the band, with the date parts the rule reads. */
export interface BandShowFact {
  id: number;
  dateYear: number | null;
  dateMonth: number | null;
  dateDay: number | null;
}

/** One member of the band: the person and the member dates. */
export interface MemberFact extends DateRangeParts {
  personId: number;
}

/** What the rules need to know about the band. `hunterId` is Robert Hunter's person ID, or null. */
export interface BandContext {
  isHunterBand: boolean;
  hunterId: number | null;
}

/** True when the member has no date at all: no start and no end. */
export function isUndated(member: DateRangeParts): boolean {
  return member.dateYear === null && member.dateEndYear === null;
}

function covers(show: BandShowFact, member: MemberFact, band: BandContext): boolean {
  return memberCovers({ ...member, isHunter: member.personId === band.hunterId }, { isHunterBand: band.isHunterBand, date: show });
}

/** The IDs of the people the members put on a show. */
function peopleOn(show: BandShowFact, members: readonly MemberFact[], band: BandContext): number[] {
  return [...new Set(members.filter((member) => covers(show, member, band)).map((member) => member.personId))].sort((a, b) => a - b);
}

/** The shows no member covers. With no member, every show is outside. */
export function showsOutsideMembers(shows: readonly BandShowFact[], members: readonly MemberFact[], band: BandContext): BandShowFact[] {
  return shows.filter((show) => !members.some((member) => covers(show, member, band)));
}

/**
 * How many shows get another lineup from the band when the members change from `base` to `draft`.
 * `draftBand` differs from `band` when the same save also changes the Hunter's-own-band mark.
 */
export function showsTouched(shows: readonly BandShowFact[], base: readonly MemberFact[], draft: readonly MemberFact[], band: BandContext, draftBand: BandContext = band): number {
  return shows.filter((show) => peopleOn(show, base, band).join() !== peopleOn(show, draft, draftBand).join()).length;
}
