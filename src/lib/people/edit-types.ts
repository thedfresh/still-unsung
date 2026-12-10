import type { Choice, PanelData, PanelDraft, PanelFields, SlugFields } from "@/lib/records/edit-types";
import type { InstrumentPick } from "@/lib/records/instrument-edits";

/**
 * What the person editor reads and what its form holds, beyond the shared parts in
 * `src/lib/records/edit-types.ts`. Plain values: no database, no React.
 */

export interface PersonFields extends PanelFields, SlugFields {
  name: string;
  firstName: string;
  lastName: string;
  /** The short key ("bill-gallagher"). Robert Hunter's key never changes. */
  key: string;
  /** PRIVATE: a contributor's email. */
  email: string;
}

export interface PersonDraft extends PanelDraft {
  fields: PersonFields;
  /** Other names, one text each. Found by search. */
  otherNames: string[];
  /** The default instruments, an aid when a lineup is entered. */
  instruments: InstrumentPick[];
}

export interface PersonEditData extends PanelData {
  id: number;
  rev: number;
  /** The name, for the page heading. */
  name: string;
  /** True for Robert Hunter: the key is read-only. */
  isHunter: boolean;
  draft: PersonDraft;
  instrumentChoices: Choice[];
  /** The bands the person is a member of, with the dates, as text. Edited on the band. */
  bands: Array<{ bandId: number; line: string }>;
  /** Where the person appears, as lines of text. Read-only. */
  appearances: string[];
  /** The sources that list the person as a creator, as lines of text. Read-only. */
  creditedIn: string[];
  /** The shows where the lineup rules put the person on stage, public or not (the counting module). */
  shows: number;
  /** The public page, or null when readers do not see the record. */
  publicHref: string | null;
  /** The people just before and after this one in the people list's order; null at an end. */
  neighbours: { previous: Choice | null; next: Choice | null };
}
