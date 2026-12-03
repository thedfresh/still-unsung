import { modelInfo } from "@/lib/content-access";
import type { Scope } from "./types";

/** One record a save wrote, as `writeEdits` keeps it. */
interface Written {
  type: string;
  id: number;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

/**
 * The scope of a save for the rules: the records it wrote, and those plus every record their old
 * and new rows point at (a set's show, a vocal entry's segment, a deleted attachment's note).
 * Save-side only: it reads the content model, so the import never loads it.
 */
export function saveScope(items: readonly Written[]): Scope {
  const edited = new Map<string, Set<number>>();
  const related = new Map<string, Set<number>>();
  const add = (map: Map<string, Set<number>>, type: string, id: number) => map.set(type, (map.get(type) ?? new Set()).add(id));
  for (const item of items) {
    add(edited, item.type, item.id);
    add(related, item.type, item.id);
    const fields = modelInfo(item.type).fields;
    for (const row of [item.before, item.after]) {
      for (const [name, value] of Object.entries(row ?? {})) {
        const target = fields[name]?.fk;
        if (target && typeof value === "number") add(related, target, value);
      }
    }
  }
  const lists = (map: Map<string, Set<number>>) => new Map([...map].map(([type, ids]) => [type, [...ids]]));
  return { edited: lists(edited), related: lists(related) };
}
