import { MAX_SEGMENT_NESTING, RULES, ruleOf, type VisibleKind } from "./rules";

/** Who reads: the public sees public records only; the admin sees everything. */
export type Viewer = "public" | "admin";

/**
 * A Prisma `where` for one record kind. It holds one key, `AND`, so a caller spreads it next to
 * its own conditions. Spread it only when the caller has no `AND` of its own.
 */
export interface VisibleWhere {
  AND?: object[];
}

/**
 * "No segment above is hidden", up to `MAX_SEGMENT_NESTING` levels: one `NOT` test per level. A
 * segment with no segment above passes. This form plans faster in Postgres than nested `OR`s.
 */
function noHiddenAbove(relation: string): object {
  const tests = Array.from({ length: MAX_SEGMENT_NESTING }, (_, index) => {
    let inner: object = { entity: { isPublic: false } };
    for (let level = 0; level < index; level++) inner = { [relation]: inner };
    return { [relation]: inner };
  });
  return { NOT: tests };
}

function conditions(kind: VisibleKind, inside?: VisibleKind): object[] {
  const out: object[] = [{ entity: { isPublic: true } }];
  for (const parent of ruleOf(kind).parents) {
    // A read nested under a record that is already public needs no test of that parent.
    if (parent.kind === inside) continue;
    if (parent.kind === "segmentAbove") {
      out.push(noHiddenAbove(parent.relation));
      continue;
    }
    const inner = { AND: conditions(parent.kind) };
    out.push(parent.optional ? { OR: [{ [parent.column]: null }, { [parent.relation]: inner }] } : { [parent.relation]: inner });
  }
  return out;
}

/** The kinds that sit inside another record: the ones whose table is in the rules. */
const KINDS_WITH_PARENTS = (Object.keys(RULES) as VisibleKind[]).filter((kind) => kind !== "segmentAbove" && ruleOf(kind).parents.length > 0);

function entityKindOf(kind: VisibleKind): string {
  return kind.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase();
}

/**
 * A `where` on an `Entity` row itself, for a link that may point at any kind of record (a
 * reference's target): the same rule as `visibleWhere`, picked by the row's kind.
 */
export function visibleEntityWhere(viewer: Viewer = "public"): object {
  if (viewer === "admin") return {};
  return {
    OR: [
      { isPublic: true, kind: { notIn: KINDS_WITH_PARENTS.map(entityKindOf) } },
      ...KINDS_WITH_PARENTS.map((kind) => ({ kind: entityKindOf(kind), [kind]: { is: visibleWhere(kind) } })),
    ],
  };
}

/**
 * The records of `kind` that `viewer` may see: the record's own flag, and the flag of each record
 * it sits inside (`rules.ts`). The admin viewer has no condition.
 */
export function visibleWhere(kind: VisibleKind, viewer: Viewer = "public"): VisibleWhere {
  return viewer === "admin" ? {} : { AND: conditions(kind) };
}

/**
 * The same, for a relation read inside a parent that the same query already limits with
 * `visibleWhere` (the vocal entries of a public segment): the parent `inside` is not tested again.
 */
export function visibleWithin(kind: VisibleKind, inside: VisibleKind, viewer: Viewer = "public"): VisibleWhere {
  return viewer === "admin" ? {} : { AND: conditions(kind, inside) };
}
