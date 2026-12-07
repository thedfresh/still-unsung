/**
 * The reference an agent's tools take for a record of the show editor (S18, HSA-355): the
 * record's type and ID, with the show it belongs to. "Copy reference" in the set ⋯ and the
 * Show ⋯ menus copies it. Pure: no database.
 */

/** A show's reference: `Show 1983-02-22 · ID 3231`, or `Show ID 3231` with no slug. */
export function showReference(show: { id: number; slug: string | null }): string {
  return show.slug ? `Show ${show.slug} · ID ${show.id}` : `Show ID ${show.id}`;
}

/** A catalogue record's reference (HSA-437): `Work ID 42`, `Person ID 7`. `type` is the record's type name. */
export function recordReference(type: string, id: number): string {
  return `${type} ID ${id}`;
}

/** A set's reference: `Set ID 4567 (set 2 of Show 1983-02-22 · ID 3231)`. */
export function setReference(set: { id: number; position: number }, show: { id: number; slug: string | null }): string {
  return `Set ID ${set.id} (set ${set.position} of ${showReference(show)})`;
}
