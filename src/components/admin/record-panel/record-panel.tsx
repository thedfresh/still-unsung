"use client";

import type { ReactNode } from "react";
import { TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { DraftPanel, FoundNote, PanelFacts, PanelMention, PanelUpdate } from "@/lib/records/record-panel";
import type { Choice } from "@/lib/records/edit-types";
import type { ChangeKind } from "@/lib/shows/draft";
import { PanelMentions } from "./panel-mentions";
import { PanelNotes } from "./panel-notes";

/** What the record panel needs from the editor around it. */
export interface RecordPanelProps {
  /** The record in words, for labels and titles: "the show", "set 2". */
  name: string;
  /** The words of the link to the record's changes: "Changes to this set". */
  changesLabel: string;
  /** Open the record's saved changes (the show editor's History tab, filtered to the record; HSA-357). */
  onChanges: () => void;
  /** The record's notes and mentions in the draft; undefined for a record that is not saved yet. */
  panel: DraftPanel | undefined;
  facts: PanelFacts | undefined;
  referenceKinds: Choice[];
  /** The kind of change of each note and mention that differs from the stored one, by key. */
  marks: ReadonlyMap<string, ChangeKind>;
  /** True while a save runs. */
  pending: boolean;
  update: PanelUpdate;
  /** The cite mark of a stored mention: it cites the mention's own record (HSA-358). */
  mentionCite?: (mention: PanelMention, title: string) => ReactNode;
  /** The stored notes whose text holds `q`, for "Attach a note from elsewhere" (HSA-358); a string is a refusal in words. */
  findNotes?: (q: string) => Promise<FoundNote[] | string>;
}

/** The record's outside links (read-only), and the link to its saved changes. */
function PanelFactsView({ facts, name, changesLabel, onChanges }: { facts: PanelFacts; name: string; changesLabel: string; onChanges: () => void }) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <h4 className="font-semibold">Outside links</h4>
        {facts.links.length === 0 ? (
          <p>No outside links.</p>
        ) : (
          <ul className="list-disc pl-6">
            {facts.links.map((link) => (
              <li key={`${link.system}:${link.value}`}>
                {link.system}: {link.value}
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className={`${TEXT_BUTTON_CLASS} self-start`} onClick={onChanges}>
        {changesLabel}
        <span className="sr-only"> ({name}), in the History tab</span>
      </button>
    </>
  );
}

/**
 * The record panel (HSA-337): one component for the show, each set, the opened row and each
 * entry. Notes and mentions go into the editor's draft and save with the rest. Outside links are
 * listed. The record's saved changes, with Undo, have one home: the History tab, which the
 * panel's "Changes to this …" link opens filtered to the record (HSA-357).
 */
export function RecordPanel(props: RecordPanelProps) {
  const { panel, facts, name, changesLabel, onChanges } = props;
  if (!panel) return <p>Save {name} first: notes and mentions hang from a saved record.</p>;
  return (
    <div className="flex flex-col gap-4">
      <PanelNotes {...props} panel={panel} />
      <PanelMentions {...props} panel={panel} />
      {facts ? <PanelFactsView facts={facts} name={name} changesLabel={changesLabel} onChanges={onChanges} /> : null}
    </div>
  );
}
