"use client";

import { createContext, useContext } from "react";
import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS, FIELD_CLASS, INPUT_CLASS, ROW_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";
import type { PanelFacts } from "@/lib/records/record-panel";
import type { ChangeKind, DraftDoc } from "@/lib/shows/draft";
import type { EditChoice, EditLineupBand } from "@/lib/shows/edit-types";
import type { HistoryRecord } from "./history-rail";

/** What every part of the show editor uses. The root component provides it. Nothing here saves. */
export interface EditorApi {
  /** The working copy of the show: what the page shows. */
  doc: DraftDoc;
  /** The show's stored slug, for the reference an agent's tools take; null when it has none. */
  showSlug: string | null;
  /** Change the working copy. The page keeps the result as the draft. */
  update: (change: (doc: DraftDoc) => DraftDoc) => void;
  /** The kind of change of each record that differs from the stored one, by key. */
  marks: ReadonlyMap<string, ChangeKind>;
  setTypes: EditChoice[];
  showTypes: EditChoice[];
  /** The kinds an event can have (festival, benefit …). */
  eventKinds: EditChoice[];
  /** Robert Hunter's person record, for "Did Hunter perform"; null when the archive has none. */
  hunter: EditChoice | null;
  incompleteReasons: EditChoice[];
  /** The bands whose members the lineup section shows, and the instruments an entry can pick. */
  lineupBands: EditLineupBand[];
  instruments: EditChoice[];
  /** What each record's panel shows and does not edit (outside links), by the record's key. */
  panelFacts: Record<string, PanelFacts>;
  /** Open the rail's History tab (HSA-357), filtered to one record (its `entities` ID and name), or to the whole show. */
  openHistory: (record: HistoryRecord | null) => void;
  /** The kinds a mention can have. */
  referenceKinds: EditChoice[];
  /** The evidence the draft names: a new citation's default support (HSA-230). */
  evidence: EvidenceChoice;
  /** The user's recent evidence choices, so a recent choice can be named in words. */
  recentEvidence: RecentEvidence[];
  /** The show's recordings: what a citation can name as its recording (HSA-355). */
  recordings: EditChoice[];
  /** The recording types a recording can have, and the systems an outside ID can name (HSA-360). */
  recordingTypes: EditChoice[];
  linkSystems: EditChoice[];
  /** Keep the draft on the server now, before the editor leaves the page. */
  leave: () => void;
  /** True while the draft has unsaved changes: an undo from the History tab waits until they are saved or discarded. */
  unsaved: boolean;
  /** True while a save runs: disable every control that changes the draft. */
  pending: boolean;
  /** Show a message in the alert region, for a mistake found before the draft changes. */
  fail: (message: string) => void;
  /**
   * Which row's title field takes the focus after the next render. A key press that makes or
   * moves to another row calls `request`. The row then calls `take` once, and gets true if the
   * focus is for it.
   */
  focus: { request: (segmentKey: string | null) => void; take: (segmentKey: string) => boolean };
}

const EditorContext = createContext<EditorApi | null>(null);

export const EditorProvider = EditorContext.Provider;

export function useEditor(): EditorApi {
  const api = useContext(EditorContext);
  if (!api) throw new Error("useEditor needs the show editor around it.");
  return api;
}

export const BUTTON = BUTTON_CLASS.secondary;
export const INPUT = INPUT_CLASS;
export const SECTION_CARD = ROW_CLASS;
export const PRIMARY = BUTTON_CLASS.primary;
export const SAVE = BUTTON_CLASS.save;
export const FIELD = FIELD_CLASS;
export const CHOICE = CHOICE_CLASS;
export const CHOICE_INPUT = CHOICE_INPUT_CLASS;
/**
 * A control on the one line of a setlist row (HSA-349): 28 px square, in place at all times.
 * At 1280 px and wider: muted at rest, at full strength while the row is hovered or holds the
 * focus. Under 1280 px (tablets, HSA-362): at full strength always, as a touch screen has no
 * hover. The row is the `group/row`.
 */
export const ROW_CONTROL =
  "inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-control border border-transparent px-1 text-small text-muted transition-colors hover:bg-surface group-hover/row:border-line group-hover/row:text-ink group-focus-within/row:border-line group-focus-within/row:text-ink focus-visible:border-ink focus-visible:text-ink max-xl:border-line max-xl:text-ink disabled:cursor-not-allowed disabled:opacity-60";
export { markClass, MarkWord } from "@/components/admin/drafts/marks";
