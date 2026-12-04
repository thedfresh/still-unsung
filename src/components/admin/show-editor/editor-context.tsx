"use client";

import { createContext, useContext } from "react";
import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS, FIELD_CLASS, INPUT_CLASS, ROW_CLASS } from "@/components/admin/ui/styles";
import type { ChangeKind, DraftDoc } from "@/lib/shows/draft";
import type { EditChoice, EditLineupBand } from "@/lib/shows/edit-types";

/** What every part of the show editor uses. The root component provides it. Nothing here saves. */
export interface EditorApi {
  /** The working copy of the show: what the page shows. */
  doc: DraftDoc;
  /** Change the working copy. The page keeps the result as the draft. */
  update: (change: (doc: DraftDoc) => DraftDoc) => void;
  /** The kind of change of each record that differs from the stored one, by key. */
  marks: ReadonlyMap<string, ChangeKind>;
  setTypes: EditChoice[];
  showTypes: EditChoice[];
  /** Robert Hunter's person record, for "Did Hunter perform"; null when the archive has none. */
  hunter: EditChoice | null;
  incompleteReasons: EditChoice[];
  /** The bands whose members the lineup section shows, and the instruments an entry can pick. */
  lineupBands: EditLineupBand[];
  instruments: EditChoice[];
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

// Full class names, so Tailwind finds them. A coloured edge, and a word for readers who do not see colour.
const EDGE: Record<ChangeKind, string> = {
  new: "border-l-4 border-l-green-dark",
  changed: "border-l-4 border-l-gold-darker",
  removed: "border-l-4 border-l-danger",
};
const MARK_WORD: Record<ChangeKind, string> = { new: "New", changed: "Changed", removed: "Removed" };

/** The class of a row with a mark: a coloured edge. A removed row is struck through. */
export const markClass = (kind: ChangeKind | undefined) => (kind ? `${EDGE[kind]}${kind === "removed" ? " line-through" : ""}` : "");

/** The word that names a mark, so colour is not the only sign. */
export function MarkWord({ kind }: { kind: ChangeKind | undefined }) {
  if (!kind) return null;
  const tone = kind === "new" ? "text-green-dark border-green-dark" : kind === "changed" ? "text-gold-darker border-gold-darker" : "text-danger border-danger";
  return <span className={`inline-flex w-fit items-center rounded-pill border px-2 py-0.5 text-label font-semibold ${tone}`}>{MARK_WORD[kind]}</span>;
}
