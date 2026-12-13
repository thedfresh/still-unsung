import { newNamed, newOf } from "@/lib/records/new-records";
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
export const newPersonNamed = (name: string, existing: PersonPick[], made?: PersonPick[]): PersonPick => newNamed(name, existing, made);

/** The new people among the rows' persons, each once, in order of first use. */
export const newPeopleOf = (rows: Array<{ id: number | null | undefined; label: string }>): PersonPick[] => newOf(rows);

/** The create edit of one new person: the name only. The save makes the key. */
export const newPersonEdit = (person: PersonPick): Edit => ({ op: "create", type: "Person", ref: newPersonRef(person.id), fields: { name: person.label } });

/**
 * The fields of an edit that name a person, on every record type the show and lyric drafts save: a
 * singer, a lineup entry, a taper, who spoke or transcribed a row, who said a mention, a citation's
 * contributor, a bill act; and a version's or a variant's first known from, changed by and origin.
 */
const PERSON_FIELDS: ReadonlySet<string> = new Set(["personId", "actPersonId", "taperId", "deliveredById", "transcribedById", "saidById", "contributorId", "firstKnownFromId", "changedById", "originId"]);

/**
 * The changes, with each new person they name (a negative ID in a person field) as the `ref` of
 * the person's create, and that create's change in their `needs` (HSA-513). So any person picker
 * can offer "+ New person", and the builder of its change keeps the plain ID.
 */
export function refNewPeople<C extends { edits: Edit[]; needs: string[] }>(changes: readonly C[]): C[] {
  return changes.map((change) => {
    const needs = new Set(change.needs);
    let changed = false;
    const edits = change.edits.map((edit) => {
      if (!edit.fields) return edit;
      const fields = { ...edit.fields };
      for (const [name, value] of Object.entries(edit.fields)) {
        if (!PERSON_FIELDS.has(name) || typeof value !== "number" || !isNewPerson(value)) continue;
        fields[name] = personValue(value);
        needs.add(newPersonChangeKey(value));
        changed = true;
      }
      return { ...edit, fields };
    });
    return changed ? { ...change, edits, needs: [...needs] } : change;
  });
}
