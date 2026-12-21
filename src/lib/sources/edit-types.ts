import type { Choice, DateText, FrameData, PanelData, PanelDraft, PanelFields, SlugFields, Stored } from "@/lib/records/edit-types";
import type { ListCardFacts } from "@/lib/records/list-card";

/**
 * What the source editor reads and what its form holds, beyond the shared parts in
 * `src/lib/records/edit-types.ts`. Plain values: no database, no React.
 */

export interface SourceFields extends PanelFields, SlugFields {
  /** The short key ("gallagher-list"). */
  key: string;
  /** The ID of the source kind as text; empty for no kind. */
  sourceKindId: string;
  /** The site's own title, a linked source's too (item 205). */
  title: string;
  /** The five rights fields (item 53). Empty saves as "not set". */
  licenseCode: string;
  licenseUrl: string;
  rightsHolder: string;
  creditLine: string;
  sourceUrl: string;
  /** The extracted text (OCR or a transcript), private (item 150). The archive owns it, so a linked source's text is edited too. Empty saves as "not set". */
  extractedText: string;
}

/** A creator of the source. It has no `rev` and no record of its own: the link to a person is the part an admin edits. */
export interface CreatorRow extends Stored {
  name: string;
  creatorType: string;
  personId: number | null;
  personLabel: string;
  position: number;
}

/** One work (and version) the source carries, with its place in the source: a track, a page. */
export interface ContentRow extends Stored {
  workId: number | null;
  workLabel: string;
  /** The version's ID as typed; empty for none. */
  versionId: string;
  /** The stored version's name with its kind, for the picker before its list loads. Empty for none. */
  versionLabel: string;
  place: string;
  /** The order in the source, as typed; empty for none. */
  position: string;
}

export interface SourceDraft extends PanelDraft {
  fields: SourceFields;
  /** Zotero gives the date of a linked source. Not saved for a linked source. */
  date: DateText;
  otherNames: string[];
  creators: CreatorRow[];
  contents: ContentRow[];
}

export interface SourceEditData extends PanelData, FrameData {
  id: number;
  rev: number;
  /** The title, for the page heading. */
  name: string;
  /** True when the source has a Zotero key: its date and creators come from Zotero and are read-only; its title is the site's own. */
  linked: boolean;
  zoteroKey: string;
  draft: SourceDraft;
  kindChoices: Choice[];
  /** The kind a new work of a content takes (the usual one); null when the list is empty, so no content offers "+ New work". */
  newWorkKindId: number | null;
  /** The records that cite the source, as lines of text. Read-only. */
  citedBy: string[];
  /** The list card (HSA-537): the kind line, the line under the name, and the facts the source supports by record kind. */
  card: ListCardFacts;
}
