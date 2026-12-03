/**
 * The one table of the visibility rule (HSA-290, data-model item 47): for each kind of record,
 * whose public flags it follows. A record is public when its own flag (`Entity.isPublic`) is true
 * and every record it sits inside is public too. The builders in `where.ts` (Prisma) and `sql.ts`
 * (raw SQL) both read this table, so they always agree. Nothing is stored on the parts: the answer
 * is worked out at read.
 *
 * A kind that is not in the first group follows its own flag only. A link to another record (a
 * segment's work, a lineup entry's person) is a reference, not a parent: a reader checks it on its
 * own.
 */

/** Every record kind a public read may ask about. Add a name here and a row in `RULES`. */
export type VisibleKind =
  | "set" | "segment" | "segmentAbove" | "portionEntry" | "segmentVariant" | "vocalEntry" | "rendition"
  | "lineupEntry" | "billEntry" | "placeName"
  | "show" | "work" | "person" | "band" | "place" | "source" | "recording" | "guidePage" | "showGroup"
  | "showGroupMember" | "reference" | "credit" | "workSinger" | "suitePart" | "version" | "versionPassage"
  | "variant" | "variantPassage" | "passage" | "appearance" | "sourceWork";

/** One parent: the Prisma relation, the column that holds its ID, the kind, and whether it may be empty. */
export interface Parent {
  relation: string;
  column: string;
  kind: VisibleKind;
  optional: boolean;
}

export interface Rule {
  /** The table of the kind; needed only when the kind has parents. */
  table?: string;
  parents: readonly Parent[];
}

const own: Rule = { parents: [] };

const required = (relation: string, column: string, kind: VisibleKind): Parent => ({ relation, column, kind, optional: false });
const optional = (relation: string, column: string, kind: VisibleKind): Parent => ({ relation, column, kind, optional: true });

/**
 * `segmentAbove` is a segment seen as the parent of another: only its own flag counts, and the
 * segments above it. The set and show are checked once, on the segment itself.
 */
export const RULES: Record<VisibleKind, Rule> = {
  // Kinds that sit inside another record.
  set: { table: "sets", parents: [required("show", "showId", "show")] },
  segment: {
    table: "segments",
    parents: [required("set", "setId", "set"), optional("parent", "parentId", "segmentAbove")],
  },
  segmentAbove: { table: "segments", parents: [optional("parent", "parentId", "segmentAbove")] },
  portionEntry: { table: "portion_entries", parents: [required("segment", "segmentId", "segment")] },
  segmentVariant: { table: "segment_variants", parents: [required("segment", "segmentId", "segment")] },
  vocalEntry: { table: "vocal_entries", parents: [required("segment", "segmentId", "segment")] },
  rendition: { table: "renditions", parents: [required("segment", "segmentId", "segment")] },
  lineupEntry: {
    table: "lineup_entries",
    parents: [optional("show", "showId", "show"), optional("set", "setId", "set"), optional("segment", "segmentId", "segment")],
  },
  billEntry: { table: "bill_entries", parents: [optional("show", "showId", "show")] },
  placeName: { table: "place_names", parents: [required("place", "placeId", "place")] },
  // Kinds that follow their own flag only.
  show: own,
  work: own,
  person: own,
  band: own,
  place: own,
  source: own,
  recording: own,
  guidePage: own,
  showGroup: own,
  showGroupMember: own,
  reference: own,
  credit: own,
  workSinger: own,
  suitePart: own,
  version: own,
  versionPassage: own,
  variant: own,
  variantPassage: own,
  passage: own,
  appearance: own,
  sourceWork: own,
};

/** The rule of a kind. */
export function ruleOf(kind: VisibleKind): Rule {
  return RULES[kind];
}

/**
 * How many segments above a segment the rule follows. There are no containers (item 148), so real
 * data nests at most this deep; each level costs query planning time, so the limit stays small.
 * `tests/db/visibility.test.ts` checks the rule up to this depth.
 */
export const MAX_SEGMENT_NESTING = 2;
