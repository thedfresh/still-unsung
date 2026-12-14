"use client";

import { createContext, useContext } from "react";
import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS, FIELD_CLASS, INPUT_CLASS, ROW_CLASS, ROW_CONTROL_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";
import { newPersonNamed, type PersonPick } from "@/lib/people/new-person";
import type { PanelFacts } from "@/lib/records/record-panel";
import { newPeopleInDraft } from "@/lib/shows/draft-lineup";
import type { ChangeKind, DraftDoc } from "@/lib/shows/draft";
import type { EditChoice, EditLineupBand } from "@/lib/shows/edit-types";
import type { ProposalMarks } from "@/lib/shows/proposal-marks";
import type { HistoryRecord } from "./history-panel";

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
  /** The rows whose only change is that the user moved them (HSA-528): their mark says "moved". */
  onlyMoved: ReadonlySet<string>;
  /** HSA-232: the marks of the agent's proposal that the drawer shows; empty while it is closed. */
  proposed: ProposalMarks;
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
  /** Open the History tab of the panel beside the show (HSA-357), filtered to one record (its `entities` ID and name), or to the whole show. */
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
  /** The passages of the rows' works as stored, a motif too: the labels a new passage must not take (HSA-372). */
  workPassageRows: Array<{ id: number; workId: number; label: string }>;
  /** Keep the draft on the server now, before the editor leaves the page. Settles when the server answered. */
  leave: () => Promise<boolean>;
  /** True while the draft has unsaved changes: an undo from the History tab waits until they are saved or discarded. */
  unsaved: boolean;
  /** True while a save runs: disable every control that changes the draft. */
  pending: boolean;
  /**
   * The new people and new sources made so far in this editor session, also those a form still
   * holds outside the draft. A new placeholder ID goes below all of them (`newNamed`).
   */
  madeNew: { people: Array<{ id: number; label: string }>; sources: Array<{ id: number; label: string }> };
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

/**
 * The person for a name typed at "+ New person" (HSA-513): the draft's new person with that name,
 * else a new placeholder. Any person field of the show saves it first (`refNewPeople`).
 */
export function useNewPerson(): (name: string) => PersonPick {
  const { doc, madeNew } = useEditor();
  return (name) => newPersonNamed(name, newPeopleInDraft(doc), madeNew.people);
}

export const BUTTON = BUTTON_CLASS.secondary;
export const INPUT = INPUT_CLASS;
export const SECTION_CARD = ROW_CLASS;
export const PRIMARY = BUTTON_CLASS.primary;
export const SAVE = BUTTON_CLASS.save;
export const FIELD = FIELD_CLASS;
export const CHOICE = CHOICE_CLASS;
export const CHOICE_INPUT = CHOICE_INPUT_CLASS;
/** A control on the one line of a setlist row (HSA-349): the shared `ROW_CONTROL_CLASS`. */
export const ROW_CONTROL = ROW_CONTROL_CLASS;
export { markClass, MarkWord, MarkWords, proposedClass, ProposedWord } from "@/components/admin/drafts/marks";
