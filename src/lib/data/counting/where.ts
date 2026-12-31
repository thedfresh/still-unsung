import type { Prisma } from "@/generated/prisma/client";
import { Delivery, type Extent } from "@/generated/prisma/enums";
import { countsAsPerformance } from "@/lib/counting";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { allOf, visibleWhere, visibleWithin } from "@/lib/data/visibility";

/**
 * The counting rules (HSA-292; the design's module 2.11; data-model items 80, 107, 125–127, 146):
 * each one a Prisma `where`, written once here. Every count on the site asks the database for the
 * rows that pass one of these. No page tests a row against a rule in its own code.
 *
 * Counting depends on the extent, never on the delivery: a complete or partial segment counts,
 * whether sung, played or spoken. A fragment or an aborted segment never counts.
 *
 * **One rule, three levels (HSA-295).** Each rule is cut into a show-level, a set-level and a
 * segment-level piece. Each piece tests only its own record. A read that starts from a segment
 * nests them bottom-up (`countedPlayWhere`); a read that starts from a show nests the same pieces
 * top-down (`showWithCountedPlayWhere`). Neither joins back to a level it came from.
 */

/** A lineup entry that says Hunter was absent. */
export const HUNTER_ABSENT: Prisma.LineupEntryWhereInput = { absent: true, person: { key: HUNTER_KEY } };

/** The deliveries that are a performance: every one but a recording played on air (item 107). */
const PERFORMED = Object.values(Delivery).filter(countsAsPerformance);

/** The deliveries of a song with no work: a performance, and not spoken (that is talk). */
const SONG_WITHOUT_WORK = PERFORMED.filter((delivery) => delivery !== "SPOKEN");

/**
 * What each extent is: a play (complete or partial) or only heard (a fragment, an aborted segment).
 * The type lists every extent, so a new extent fails the type check until it is placed here.
 */
const EXTENT_COUNTS: Record<Extent, "played" | "heard"> = { COMPLETE: "played", PARTIAL: "played", FRAGMENT: "heard", ABORTED: "heard" };

const extentsThat = (counts: "played" | "heard") => (Object.keys(EXTENT_COUNTS) as Extent[]).filter((extent) => EXTENT_COUNTS[extent] === counts);

/** The extents of a play, and of a segment that is only heard. */
export const PLAYED_EXTENTS: readonly Extent[] = extentsThat("played");
export const HEARD_EXTENTS: readonly Extent[] = extentsThat("heard");

/** A set whose type counts (item 31); a soundcheck does not. */
const COUNTED_SET_TYPE: Prisma.SetWhereInput = { setType: { includeInStats: true } };
const UNCOUNTED_SET_TYPE: Prisma.SetWhereInput = { setType: { includeInStats: false } };

// --- The show level ---

/**
 * A listed show (item 189): visible; it took place, at any certainty; and no entry says Hunter was
 * absent from it (item 127). Any show type: a studio session or an interview is listed. The show
 * lists and their result counts read this rule; a canceled, spurious or status-unknown show is
 * never listed by default.
 */
export function listedShowWhere(): Prisma.ShowWhereInput {
  return allOf(visibleWhere("show"), { status: "TOOK_PLACE", lineup: { none: HUNTER_ABSENT } });
}

/**
 * A counted show: a listed show whose show type counts (item 30). Every stat (times played, gaps,
 * debuts) reads this rule. The shows of a person, a band or a place read `listedShowWhere`: a
 * studio session or an interview counts there.
 */
export function countedShowWhere(): Prisma.ShowWhereInput {
  return allOf(listedShowWhere(), { showType: { includeInStats: true } });
}

/**
 * A show that wasn't (item 149): visible, and canceled, spurious, or a show-level entry says
 * Hunter was absent. None of these counts. The "Shows that weren't" page lists exactly these. A
 * show of unknown status is not listed either, but it is not one of them.
 */
export function showThatWasNotWhere(): Prisma.ShowWhereInput {
  return allOf(visibleWhere("show"), {
    OR: [{ status: { in: ["CANCELED", "SPURIOUS"] } }, { lineup: { some: HUNTER_ABSENT } }],
  });
}

// --- The set level ---

/**
 * The set's own part, inside a show that is tested on its own: visible within its show, and no
 * entry says Hunter was absent from the set (item 125). `extra` adds the set-type condition.
 */
function setLevel(extra: Prisma.SetWhereInput = {}): Prisma.SetWhereInput {
  return allOf(visibleWithin("set", "show"), { lineup: { none: HUNTER_ABSENT } }, extra);
}

// --- The segment level ---

/**
 * A work of a kind that counts as a song by default (item 94: song, instrumental; not a poem).
 * The counts read it, and the admin song list's "Hunter songs" choice keeps these works.
 */
export function songKindWhere(): Prisma.WorkWhereInput {
  return { workKind: { tickedByDefault: true } };
}

/**
 * A performed song, not talk (one join of the work):
 * - a segment of a work whose kind is ticked by default (item 94; `anyKind` drops that condition,
 *   for a work's own page). Its delivery in force is a performance: its own, else the work's
 *   default (item 101). A spoken segment of a song counts: a song recited whole is a play of it.
 * - a segment with no work that is not spoken and not a recording played (an unknown song).
 * A recording played on air never counts (item 107).
 */
function performedSongWhere(anyKind: boolean): Prisma.SegmentWhereInput {
  const kind: Prisma.WorkWhereInput = anyKind ? {} : songKindWhere();
  return {
    OR: [
      { workId: null, OR: [{ delivery: null }, { delivery: { in: SONG_WITHOUT_WORK } }] },
      { delivery: { in: PERFORMED }, work: kind },
      { delivery: null, work: allOf(kind, { OR: [{ defaultDelivery: null }, { defaultDelivery: { in: PERFORMED } }] }) },
    ],
  };
}

/**
 * The segment's own part, inside a set that is tested on its own: visible within its set, and no
 * entry says Hunter was absent from the segment (item 125). `extra` adds more conditions.
 */
function segmentOwn(extra: Prisma.SegmentWhereInput = {}): Prisma.SegmentWhereInput {
  return allOf(visibleWithin("segment", "set"), { lineup: { none: HUNTER_ABSENT } }, extra);
}

/** The segment level of a play or a heard segment: its own part, and a performed song. `extra` adds the extent. */
function segmentLevel(anyKind: boolean, extra: Prisma.SegmentWhereInput = {}): Prisma.SegmentWhereInput {
  return segmentOwn(allOf(performedSongWhere(anyKind), extra));
}

/** Bottom-up: a segment that passes `segment`, in a set that passes `set`, at a counted show. */
function fromSegment(segment: Prisma.SegmentWhereInput, set: Prisma.SetWhereInput): Prisma.SegmentWhereInput {
  return allOf(segment, { set: allOf(set, { show: countedShowWhere() }) });
}

export interface KindOption {
  /** Leave out the work-kind condition: a work's own page counts a poem's readings by the same rule. */
  anyKind?: boolean;
}

/** The set and the segment level of a counted play: complete or partial, in a set whose type counts. */
function playLevels(anyKind: boolean) {
  return { set: setLevel(COUNTED_SET_TYPE), segment: segmentLevel(anyKind, { extent: { in: [...PLAYED_EXTENTS] } }) };
}

/**
 * A counted play: a performed song segment at a counted show (above), complete or partial, in a
 * set whose type counts (item 31: not a soundcheck). A song only probably played counts (item 126).
 * Read from the segment: the pieces nest bottom-up.
 */
export function countedPlayWhere({ anyKind = false }: KindOption = {}): Prisma.SegmentWhereInput {
  const levels = playLevels(anyKind);
  return fromSegment(levels.segment, levels.set);
}

/**
 * A play wherever it is: the set and segment levels of `countedPlayWhere`, at any show (item 191).
 * The admin's "words documented" counts a segment by this rule, so a studio session or a show not
 * yet public still shows its work left.
 */
export function playWhere(): Prisma.SegmentWhereInput {
  const levels = playLevels(false);
  return allOf(levels.segment, { set: levels.set });
}

/**
 * A counted show with a counted play: the same pieces as `countedPlayWhere`, read from the show
 * (top-down). `segment` adds a condition on the play (one work). The play index and the show list's
 * song filter read it.
 */
export function showWithCountedPlayWhere(segment: Prisma.SegmentWhereInput = {}): Prisma.ShowWhereInput {
  const levels = playLevels(false);
  return allOf(countedShowWhere(), { sets: { some: allOf(levels.set, { segments: { some: allOf(levels.segment, segment) } }) } });
}

/**
 * A listed show where a song is played (item 189): the show list's song filter. A play by its
 * extent (complete or partial; a fragment is not a play, A2.6), in a set of any type: the list
 * shows results, so a studio session or a soundcheck play is found, though neither counts.
 * `segment` adds a condition on the play (one work).
 */
export function listedShowWithPlayWhere(segment: Prisma.SegmentWhereInput = {}): Prisma.ShowWhereInput {
  const play = segmentLevel(false, { extent: { in: [...PLAYED_EXTENTS] } });
  return allOf(listedShowWhere(), { sets: { some: allOf(setLevel(), { segments: { some: allOf(play, segment) } }) } });
}

/**
 * A played segment of a work at a listed show, by the rule of `listedShowWithPlayWhere` seen from
 * the segment: the show list's Song picker counts each song's shows from these (HSA-679).
 */
export function listedPlayWhere(): Prisma.SegmentWhereInput {
  return allOf(segmentLevel(false, { extent: { in: [...PLAYED_EXTENTS] }, workId: { not: null } }), { set: allOf(setLevel(), { show: listedShowWhere() }) });
}

/**
 * A performed song segment at a listed show whose type does not count (item 189): a studio
 * session, an interview. Any extent and any set type. The song page lists it, marked with the show
 * type; it counts in nothing.
 */
export function atUncountedShowWhere({ anyKind = false }: KindOption = {}): Prisma.SegmentWhereInput {
  return allOf(segmentLevel(anyKind), { set: allOf(setLevel(), { show: allOf(listedShowWhere(), { showType: { includeInStats: false } }) }) });
}

/**
 * Heard, never a play (item 146): a performed song segment at a counted show that is a fragment or
 * aborted, or any such segment of a set whose type does not count (a soundcheck). A quote is heard
 * too: see `quotedWhere`.
 */
export function heardWhere({ anyKind = false }: KindOption = {}): Prisma.SegmentWhereInput {
  return allOf(fromSegment(segmentLevel(anyKind), setLevel()), {
    OR: [{ extent: { in: [...HEARD_EXTENTS] } }, { set: UNCOUNTED_SET_TYPE }],
  });
}

/**
 * A counted play or a heard segment, in one read: what `countedPlayWhere` passes, and what
 * `heardWhere` passes. The two rules share the show, set and segment pieces and differ only in the
 * extent and the set type. Every extent is a played one or a heard one (`EXTENT_COUNTS`), and a
 * set's type counts or not, so the union of the two rules is the shared pieces alone.
 * `playedOrHeardMark` (`heard.ts`) tells the two apart. `set` limits the sets (the sets of some
 * shows); it joins with the set level, so the database starts from those sets.
 */
export function playedOrHeardWhere(set: Prisma.SetWhereInput = {}): Prisma.SegmentWhereInput {
  return fromSegment(segmentLevel(false), setLevel(set));
}

/**
 * A performed song segment at a listed show, of any show type (item 189): what `playedOrHeardWhere`
 * or `atUncountedShowWhere` passes. Those two rules share the segment and set levels and differ
 * only in the show: a counted show (a listed show whose type counts) or a listed show whose type
 * does not count. Every show type counts or not, so their union is the shared pieces at a listed
 * show: one rule, stated once (HSA-601). The show cards mark these segments, and a song page's rows
 * come from them (`readWorkRows`). `set` limits the sets.
 */
export function performedAtListedShowWhere(set: Prisma.SetWhereInput = {}, { anyKind = false }: KindOption = {}): Prisma.SegmentWhereInput {
  return allOf(segmentLevel(anyKind), { set: allOf(setLevel(set), { show: listedShowWhere() }) });
}

/** The rule key of the reference kind that says a segment quotes a work (item 80). */
export const QUOTE_RULE_KEY = "quotes";

/**
 * A quote of the work that is heard: a public "quotes" reference from a segment at a counted show,
 * in a set whose type counts (item 80). A quote in a soundcheck is not heard. `workId` null: of any work.
 */
export function quotedWhere(workId: number | number[] | null): Prisma.ReferenceWhereInput {
  return allOf(visibleWhere("reference"), {
    // Null: a quote of any work (the song list's heard-only songs, HSA-581).
    ...(workId === null ? {} : { toId: Array.isArray(workId) ? { in: workId } : workId }),
    referenceKind: { ruleKey: QUOTE_RULE_KEY },
    from: { segment: { is: fromSegment(segmentOwn(), setLevel(COUNTED_SET_TYPE)) } },
  });
}
