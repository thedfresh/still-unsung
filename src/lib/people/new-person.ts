import { typedName } from "@/lib/records/new-records";
import type { Edit } from "@/lib/shows/edit-edits";

/**
 * A person made inside another editor (data-model item 152). Until the save, the draft holds the
 * person as a row's `personId` that is negative, with the typed name as the label. The save makes
 * the person in the same call as the row that uses them: a `create` of the person with a `ref`,
 * and the row points at that `ref`. One change and one undo cover both. The key is not made here:
 * the save makes it from the name (`keyFor`, beside the slug rule). Pure: no database, no React.
 */

/** True for the placeholder ID of a person the draft will make. */
export const isNewPerson = (id: number | null | undefined): id is number => typeof id === "number" && id < 0;

/** The `ref` of a new person's create edit. */
export const newPersonRef = (id: number): string => `new-person-${-id}`;

/** What a row sends for its person: the ID of a stored person, or the `ref` of the one the save makes. */
export const personValue = (id: number): number | { ref: string } => (isNewPerson(id) ? { ref: newPersonRef(id) } : id);

/** The key of the change that makes the new person, so a row can need it. */
export const newPersonChangeKey = (id: number): string => `np-${-id}`;

export interface PersonPick {
  id: number;
  label: string;
}

/**
 * The person for a typed name: the new person the draft already has with that name (one person
 * for one name), else a new placeholder. `existing` are the new people already in the draft.
 */
export function newPersonNamed(name: string, existing: PersonPick[]): PersonPick {
  const label = typedName(name);
  const same = existing.find((person) => person.label.toLowerCase() === label.toLowerCase());
  return same ?? { id: Math.min(0, ...existing.map((person) => person.id)) - 1, label };
}

/** The new people among the rows' persons, each once, in order of first use. */
export function newPeopleOf(rows: Array<{ id: number | null | undefined; label: string }>): PersonPick[] {
  const seen = new Map<number, PersonPick>();
  for (const row of rows) if (isNewPerson(row.id) && !seen.has(row.id)) seen.set(row.id, { id: row.id, label: row.label });
  return [...seen.values()];
}

/** The create edit of one new person: the name only. The save makes the key. */
export const newPersonEdit = (person: PersonPick): Edit => ({ op: "create", type: "Person", ref: newPersonRef(person.id), fields: { name: person.label } });
