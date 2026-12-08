import type { Scope } from "./types";

/** One record a save wrote, as `writeEdits` keeps it. */
export interface Written {
  op: string;
  type: string;
  id: number;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

/**
 * The groups a written record is part of, for a rule about the group: a set is one of its show's
 * sets (rule 9), a bill row one of its show's acts (16), a segment one of its set's rows (11), a
 * vocal entry or a portion entry a part of its segment (12, 13), a name one of its place's names
 * (19), an attachment one of its note's (20), a default singer one of its work's (38). A record an
 * edit only points at (a segment's work) is not in the scope.
 */
const GROUPS: Record<string, ReadonlyArray<readonly [field: string, type: string]>> = {
  Set: [["showId", "Show"]],
  BillEntry: [["showId", "Show"]],
  Segment: [["setId", "Set"]],
  VocalEntry: [["segmentId", "Segment"]],
  PortionEntry: [["segmentId", "Segment"]],
  Rendition: [["segmentId", "Segment"]],
  Appearance: [["segmentId", "Segment"]],
  SegmentVariant: [["segmentId", "Segment"]],
  PlaceName: [["placeId", "Place"]],
  NoteAttachment: [["noteId", "Note"]],
  WorkSinger: [["workId", "Work"]],
};

/**
 * The scope of a save for the rules: the records it wrote (`edited`), and those plus the groups
 * that they are in, before and after the change (`related`).
 */
export function saveScope(items: readonly Written[]): Scope {
  const edited = new Map<string, Set<number>>();
  const related = new Map<string, Set<number>>();
  const add = (map: Map<string, Set<number>>, type: string, id: number) => map.set(type, (map.get(type) ?? new Set()).add(id));
  for (const item of items) {
    add(edited, item.type, item.id);
    add(related, item.type, item.id);
    for (const [field, type] of GROUPS[item.type] ?? []) {
      for (const row of [item.before, item.after]) {
        const value = row?.[field];
        if (typeof value === "number") add(related, type, value);
      }
    }
  }
  const lists = (map: Map<string, Set<number>>) => new Map([...map].map(([type, ids]) => [type, [...ids]]));
  return { edited: lists(edited), related: lists(related) };
}
