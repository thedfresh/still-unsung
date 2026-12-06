"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { checkUndoAction } from "@/app/admin/changes/undo-action";
import { TextLink } from "@/components/admin/ui/components";
import { UndoRefusal } from "@/components/admin/undo-refusal";
import { BUTTON_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import type { DraftPanel, FoundNote, PanelChangeLine, PanelFacts, PanelMention, PanelUpdate } from "@/lib/records/record-panel";
import type { Choice } from "@/lib/records/edit-types";
import type { ChangeKind } from "@/lib/shows/draft";
import { PanelMentions } from "./panel-mentions";
import { PanelNotes } from "./panel-notes";

/** What the record panel needs from the editor around it. */
export interface RecordPanelProps {
  /** The record in words, for labels and titles: "the show", "set 2". */
  name: string;
  /** The heading of the recent changes: "Recent changes" unless the editor names it ("Changes to this entry"). */
  changesHeading?: string;
  /** The record's notes and mentions in the draft; undefined for a record that is not saved yet. */
  panel: DraftPanel | undefined;
  facts: PanelFacts | undefined;
  referenceKinds: Choice[];
  /** The kind of change of each note and mention that differs from the stored one, by key. */
  marks: ReadonlyMap<string, ChangeKind>;
  /** True while a save runs. */
  pending: boolean;
  /** True while the draft has unsaved changes. Undo waits: a stale draft could write the undone value back. */
  unsaved: boolean;
  update: PanelUpdate;
  /** Keep the draft on the server before the page leaves for the undo. */
  leave: () => void;
  /** The cite mark of a stored mention: it cites the mention's own record (HSA-358). */
  mentionCite?: (mention: PanelMention, title: string) => ReactNode;
  /** The stored notes whose text holds `q`, for "Attach a note from elsewhere" (HSA-358); a string is a refusal in words. */
  findNotes?: (q: string) => Promise<FoundNote[] | string>;
}

/** One past change, with Undo: a trial run first, so a refusal shows here in plain words. The lyric page's History tab lists them too. */
export function ChangeItem({ line, leave, unsaved }: { line: PanelChangeLine; leave: () => void; unsaved: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string[] | null>(null);
  async function tryUndo() {
    setBusy(true);
    const result = await checkUndoAction({ changesetId: line.changesetId });
    setBusy(false);
    const messages = result.ok ? result.data : [result.error.message];
    if (messages.length > 0) return setRefused(messages);
    leave();
    router.push(`/admin/changes/${line.changesetId}/undo`);
  }
  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span>
          {line.when}: {line.summary} ({line.action})
        </span>
        <TextLink href={`/admin/changes#change-${line.changesetId}`}>Change {line.changesetId}</TextLink>
        <button type="button" disabled={busy || unsaved} aria-describedby={unsaved ? `undo-wait-${line.changesetId}` : undefined} className={BUTTON_CLASS.secondary} onClick={tryUndo}>
          Undo change {line.changesetId}
        </button>
        {unsaved ? (
          <span id={`undo-wait-${line.changesetId}`} className={HINT_CLASS}>
            Save or discard your changes first.
          </span>
        ) : null}
      </div>
      {refused ? <UndoRefusal title={`Change ${line.changesetId} cannot be undone now:`} messages={refused} /> : null}
    </li>
  );
}

/** The record's outside links and recent changes. Read-only; each change can be undone. */
function PanelFactsView({ facts, leave, unsaved, heading }: { facts: PanelFacts; leave: () => void; unsaved: boolean; heading: string }) {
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
      <div className="flex flex-col gap-2">
        <h4 className="font-semibold">{heading}</h4>
        {facts.changes.length === 0 ? (
          <p>No changes saved yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {facts.changes.map((line) => (
              <ChangeItem key={line.changesetId} line={line} leave={leave} unsaved={unsaved} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/**
 * The record panel (HSA-337): one component for the show, each set and the opened row. Notes and
 * mentions go into the editor's draft and save with the rest. Outside links and recent changes
 * are listed; Undo uses the one undo function.
 */
export function RecordPanel(props: RecordPanelProps) {
  const { panel, facts, name, leave, unsaved, changesHeading = "Recent changes" } = props;
  if (!panel) return <p>Save {name} first: notes and mentions hang from a saved record.</p>;
  return (
    <div className="flex flex-col gap-4">
      <PanelNotes {...props} panel={panel} />
      <PanelMentions {...props} panel={panel} />
      {facts ? <PanelFactsView facts={facts} leave={leave} unsaved={unsaved} heading={changesHeading} /> : null}
    </div>
  );
}
