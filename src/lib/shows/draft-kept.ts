import type { EvidenceChoice } from "@/lib/evidence-choice";
import { draftOfData, type DraftDoc } from "./draft";
import { fillSegmentValues, fillSetFields } from "./draft-details";
import { fillEntryPages } from "./draft-entry-page";
import { fillLineup } from "./draft-lineup";
import { fillLyrics } from "./draft-lyrics";
import { fillPanels } from "./draft-panels";
import { fillRecordings } from "./draft-recordings";
import { fillShowFields } from "./draft-show";
import { fillTapeWants } from "./draft-tape-want";
import type { ShowEditData } from "./edit-types";

/**
 * What the server keeps of a show's draft: the base it started from, the working copy and the
 * evidence. The show editor keeps it, and a lyric page opened from a row of the show keeps it too
 * (HSA-373). Pure: no database, no React.
 */
export interface KeptShowDraft {
  v: 1;
  /** The stored show as the draft started from it. Each edit carries the version it read here. */
  base: DraftDoc;
  /** What the page shows: the base plus the draft's changes. */
  work: DraftDoc;
  choice: EvidenceChoice;
}

/**
 * The kept draft of this show, filled from the stored show where it was kept before a part of the
 * draft existed; null when none is kept, or when it is of another shape.
 */
export function openKeptShowDraft(kept: unknown, show: ShowEditData): KeptShowDraft | null {
  if (kept === null || typeof kept !== "object") return null;
  const value = kept as Partial<KeptShowDraft>;
  if (!(value.v === 1 && value.work?.showId === show.id && value.base?.showId === show.id && value.choice)) return null;
  const found = value as KeptShowDraft;
  const stored = draftOfData(show);
  // A draft kept before the lineup existed opens with its lineup filled from the stored show.
  // A draft kept before the one date box opens with its other show facts filled from the stored show.
  // A draft kept before the opened row held every segment field opens with them filled the same way.
  // A draft kept before the record panels opens with the stored panels and its show notes in the show's panel.
  // A draft kept before a set held its page text and public mark opens with the stored ones.
  // A draft kept before the entries held their page text and public mark (HSA-358) opens with the stored ones.
  // A draft kept before the recordings were edited here (HSA-360) opens with the stored ones.
  // A draft kept before the row's lyric records were edited here (HSA-372) opens with the stored ones.
  // A draft kept before the tapes page entry was edited here (HSA-628) opens with the stored one.
  const fill = (doc: DraftDoc) => fillTapeWants(fillLyrics(fillRecordings(fillPanels(fillEntryPages(fillSetFields(fillSegmentValues(fillShowFields(fillLineup(doc, stored), stored), stored), stored), stored), stored), stored), stored), stored);
  return { ...found, base: fill(found.base), work: fill(found.work) };
}
