import { RULES, ruleOf, type VisibleKind } from "./rules";

/** Who reads: the public sees public records only; the admin sees everything. */
export type Viewer = "public" | "admin";

/**
 * A Prisma `where` for one record kind. It holds one key, `AND`. Spreading it next to a key
 * named `AND` of the caller's own drops the visibility rule without a warning. To add a condition
 * that has its own `AND`, join the two with `allOf`.
 */
export interface VisibleWhere {
  AND?: object[];
}

/** Join filters so that all of them hold. Use it instead of spreading a visibility filter next to an `AND`. */
export function allOf(...filters: object[]): { AND: object[] } {
  return { AND: filters.filter((filter) => Object.keys(filter).length > 0) };
}

function conditions(kind: VisibleKind, inside?: VisibleKind): object[] {
  const out: object[] = [{ entity: { isPublic: true } }];
  for (const parent of ruleOf(kind).parents) {
    // A read nested under a record that is already public needs no test of that parent.
    if (parent.kind === inside) continue;
    const inner = { AND: conditions(parent.kind) };
    out.push(parent.optional ? { OR: [{ [parent.column]: null }, { [parent.relation]: inner }] } : { [parent.relation]: inner });
  }
  return out;
}

/** The kinds that sit inside another record: the ones whose table is in the rules. */
const KINDS_WITH_PARENTS = (Object.keys(RULES) as VisibleKind[]).filter((kind) => ruleOf(kind).parents.length > 0);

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
      ...KINDS_WITH_PARENTS.map((kind) => visibleEntityOfKindWhere(entityKindOf(kind))),
    ],
  };
}

/**
 * The same rule for `Entity` rows of one kind (an `EntityKind` value). To test a long list of
 * records, ask once per kind with this: `visibleEntityWhere` joins the tables of every kind, and a
 * statement that holds it several times costs the database seconds to prepare, on any data.
 */
export function visibleEntityOfKindWhere(entityKind: string): object {
  const kind = KINDS_WITH_PARENTS.find((one) => entityKindOf(one) === entityKind);
  return kind ? { kind: entityKind, [kind]: { is: visibleWhere(kind) } } : { kind: entityKind, isPublic: true };
}

/**
 * The records of `kind` that `viewer` may see: the record's own flag, and the flag of each record
 * it sits inside (`rules.ts`). The admin viewer has no condition.
 */
export function visibleWhere(kind: VisibleKind, viewer: Viewer = "public"): VisibleWhere {
  return viewer === "admin" ? {} : { AND: conditions(kind) };
}

/**
 * The records of `kind` that the public may not see: the opposite of `visibleWhere`. The admin
 * show list's "not public" filter (HSA-404).
 */
export function hiddenWhere(kind: VisibleKind): object {
  return { NOT: { AND: conditions(kind) } };
}

/**
 * The same, for a relation read inside a parent that the same query already limits with
 * `visibleWhere` (the vocal entries of a public segment): the parent `inside` is not tested again.
 */
export function visibleWithin(kind: VisibleKind, inside: VisibleKind, viewer: Viewer = "public"): VisibleWhere {
  return viewer === "admin" ? {} : { AND: conditions(kind, inside) };
}
