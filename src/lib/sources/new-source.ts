import { newNamed, newOf } from "@/lib/records/new-records";
import type { Edit } from "@/lib/shows/edit-edits";

/**
 * A source made inside the cite form (HSA-407), the same way as a new person (item 152,
 * `src/lib/people/new-person.ts`). Until the save, the draft holds the source as a citation's
 * `sourceId` that is negative, with the typed title as the label. The save makes the source in the
 * same call as the citation that uses it: a `create` with a `ref`, and the citation points at that
 * `ref`. The save makes the key from the title (`fillRecordKey`). Pure: no database, no React.
 */

/** True for the placeholder ID of a source the draft will make. */
export const isNewSource = (id: number | null | undefined): id is number => typeof id === "number" && id < 0;

/** The `ref` of a new source's create edit. */
export const newSourceRef = (id: number): string => `new-source-${-id}`;

/** What a citation sends for its source: the ID of a stored source, or the `ref` of the one the save makes. */
export const sourceValue = (id: number): number | { ref: string } => (isNewSource(id) ? { ref: newSourceRef(id) } : id);

/** The key of the change that makes the new source, so a citation can need it. */
export const newSourceChangeKey = (id: number): string => `ns-${-id}`;

export interface SourcePick {
  id: number;
  label: string;
}

/** The source for a typed title: the new source the draft already has with that title, else a new placeholder. */
export const newSourceNamed = (title: string, existing: SourcePick[], made?: SourcePick[]): SourcePick => newNamed(title, existing, made);

/** The new sources among these citations, each once, in order of first use. */
export const newSourcesOf = (rows: Array<{ id: number | null | undefined; label: string }>): SourcePick[] => newOf(rows);

/** The create edit of one new source: the title only. The save makes the key. */
export const newSourceEdit = (source: SourcePick): Edit => ({ op: "create", type: "Source", ref: newSourceRef(source.id), fields: { title: source.label } });
