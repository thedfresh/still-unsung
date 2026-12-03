import type { Prisma } from "@/generated/prisma/client";
import { Delivery } from "@/generated/prisma/enums";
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
 */

/** A lineup entry that says Hunter was absent. */
const HUNTER_ABSENT: Prisma.LineupEntryWhereInput = { absent: true, person: { key: HUNTER_KEY } };

/** The deliveries that are a performance: every one but a recording played on air (item 107). */
const PERFORMED = Object.values(Delivery).filter(countsAsPerformance);

/** The deliveries of a song with no work: a performance, and not spoken (that is talk). */
const SONG_WITHOUT_WORK = PERFORMED.filter((delivery) => delivery !== "SPOKEN");

/**
 * A counted show: visible; it took place, at any certainty; a show type that counts (item 30);
 * and no entry says Hunter was absent from it (item 127). A canceled, spurious or status-unknown
 * show never counts.
 */
export function countedShowWhere(): Prisma.ShowWhereInput {
  return allOf(visibleWhere("show"), {
    status: "TOOK_PLACE",
    OR: [{ showTypeId: null }, { showType: { includeInStats: true } }],
    lineup: { none: HUNTER_ABSENT },
  });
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
  const kind: Prisma.WorkWhereInput = anyKind ? {} : { workKind: { tickedByDefault: true } };
  return {
    OR: [
      { workId: null, OR: [{ delivery: null }, { delivery: { in: SONG_WITHOUT_WORK } }] },
      { delivery: { in: PERFORMED }, work: kind },
      { delivery: null, work: allOf(kind, { OR: [{ defaultDelivery: null }, { defaultDelivery: { in: PERFORMED } }] }) },
    ],
  };
}

/**
 * A visible segment at a counted show, with no entry saying Hunter was absent from its set or from
 * the segment itself (item 125). `set` adds conditions on the set. The set and the show are each
 * joined once: the segment's and the set's own flags are tested here (`visibleWithin`), the show's
 * in `countedShowWhere`.
 */
function atCountedShowWhere(set: Prisma.SetWhereInput = {}): Prisma.SegmentWhereInput {
  return allOf(visibleWithin("segment", "set"), {
    lineup: { none: HUNTER_ABSENT },
    set: allOf(visibleWithin("set", "show"), { lineup: { none: HUNTER_ABSENT }, show: countedShowWhere() }, set),
  });
}

export interface KindOption {
  /** Leave out the work-kind condition: a work's own page counts a poem's readings by the same rule. */
  anyKind?: boolean;
}

/**
 * A counted play: a performed song segment at a counted show (above), complete or partial, in a
 * set whose type counts (item 31: not a soundcheck). A song only probably played counts (item 126).
 */
export function countedPlayWhere({ anyKind = false }: KindOption = {}): Prisma.SegmentWhereInput {
  return allOf(atCountedShowWhere({ setType: { includeInStats: true } }), performedSongWhere(anyKind), {
    extent: { in: ["COMPLETE", "PARTIAL"] },
  });
}

/**
 * Heard, never a play (item 146): a performed song segment at a counted show that is a fragment or
 * aborted, or any such segment of a set whose type does not count (a soundcheck). A quote is heard
 * too: see `quotedWhere`.
 */
export function heardWhere({ anyKind = false }: KindOption = {}): Prisma.SegmentWhereInput {
  return allOf(atCountedShowWhere(), performedSongWhere(anyKind), {
    OR: [{ extent: { in: ["FRAGMENT", "ABORTED"] } }, { set: { setType: { includeInStats: false } } }],
  });
}

/**
 * A quote of the work that is heard: a public "quotes" reference from a segment at a counted show,
 * in a set whose type counts (item 80). A quote in a soundcheck is not heard.
 */
export function quotedWhere(workId: number): Prisma.ReferenceWhereInput {
  return allOf(visibleWhere("reference"), {
    toId: workId,
    referenceKind: { ruleKey: "quotes" },
    from: { segment: { is: atCountedShowWhere({ setType: { includeInStats: true } }) } },
  });
}
