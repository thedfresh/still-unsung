import { setNumberOf } from "@/lib/data/rules/set-numbers";

/**
 * The set types a setbreak decides (architecture 3.1, `splitSet`): the type of the new set, and
 * the later sets that count up by one. The show editor's draft and the server's split call it, so
 * the two never differ. Pure: no database, no React.
 */

export interface SetTypeChoice {
  id: number;
  label: string;
}

/** The set type that follows a type in the list (First set, then Second set), or the same one at the end. */
export function nextSetTypeId(setTypes: SetTypeChoice[], current: number | undefined): number {
  const at = setTypes.findIndex((t) => t.id === current);
  return (setTypes[at + 1] ?? setTypes[at] ?? setTypes[0])?.id ?? 0;
}

/** The type that has number `n`, in the style of `like` ("Set 2" or "Second set"). */
export function typeNumbered(setTypes: SetTypeChoice[], n: number, like: string): SetTypeChoice | undefined {
  const digits = /\d/.test(like);
  const found = setTypes.filter((t) => {
    const number = setNumberOf(t.label);
    return number !== null && !number.plain && number.n === n;
  });
  return found.find((t) => /\d/.test(t.label) === digits) ?? found[0];
}

/**
 * A setbreak in the set at `index` of `typeIds` (the types of a show's sets, in order): the new
 * set follows it and has the next numbered type ("Second set" after "First set"). A set with the
 * plain type "Set" becomes "First set". The numbered sets after it count up by one, so the numbers
 * stay in order. Encore and the other types stay as they are. `retyped` maps the index of a set
 * to its new type.
 */
export function planBreak(setTypes: SetTypeChoice[], typeIds: number[], index: number): { newTypeId: number; retyped: Map<number, number> } {
  const label = (id: number) => setTypes.find((t) => t.id === id)?.label ?? "";
  const currentId = typeIds[index];
  const here = setNumberOf(label(currentId));
  const next = here ? typeNumbered(setTypes, here.n + 1, label(currentId)) : undefined;
  const retyped = new Map<number, number>();
  const first = here?.plain && next ? typeNumbered(setTypes, 1, label(currentId)) : undefined;
  if (first) retyped.set(index, first.id);
  if (here && next) {
    typeIds.forEach((id, i) => {
      if (i <= index) return;
      const number = setNumberOf(label(id));
      if (!number || number.plain || number.n < here.n + 1) return;
      const shifted = typeNumbered(setTypes, number.n + 1, label(id));
      if (shifted) retyped.set(i, shifted.id);
    });
  }
  return { newTypeId: next?.id ?? nextSetTypeId(setTypes, currentId), retyped };
}
