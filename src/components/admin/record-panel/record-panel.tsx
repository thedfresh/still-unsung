"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { undoRefusals } from "@/components/admin/undo-refusals";
import { TextLink } from "@/components/admin/ui/components";
import { changeHref } from "@/lib/record-links";
import { UndoRefusal } from "@/components/admin/undo-refusal";
import { BUTTON_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { ExternalIdList } from "@/components/admin/record-editor/panel-links";
import { addExternalId, patchExternalId, removeExternalId, type DraftPanel, type FoundNote, type PanelChangeLine, type PanelFacts, type PanelMention, type PanelUpdate } from "@/lib/records/record-panel";
import type { Choice } from "@/lib/records/edit-types";
import type { ChangeKind } from "@/lib/shows/draft";
import { PanelMentions } from "./panel-mentions";
import { PanelNotes } from "./panel-notes";

/** What the record panel needs from the editor around it. */
export interface RecordPanelProps {
  /** The record in words, for labels and titles: "the show", "set 2". */
  name: string;
  /** The record's saved changes go one of two ways. The show editor gives a link that opens its History tab on the record (HSA-357): `changesLabel` is its words, "Changes to this set". */
  changesLabel?: string;
  onChanges?: () => void;
  /** The other way, the lyric page's: the recent changes listed in the panel, with their Undo. `changesHeading` is the list's heading, "Recent changes" unless the editor names it; `unsaved` is true while the draft has unsaved changes, and Undo waits: a stale draft could write the undone value back; `leave` keeps the draft on the server before the page leaves for the undo. */
  changesHeading?: string;
  unsaved?: boolean;
  leave?: () => void;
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
  /** The systems an outside ID can name. Given, the panel edits the record's outside IDs (HSA-360); else it lists them. */
  linkSystems?: Choice[];
  /** The person for a name typed at "+ New person" in a mention's "Said by". Given only where the draft saves a new person there (the show editor, HSA-513). */
  makePerson?: (name: string) => { id: number; label: string };
}

/**
 * The record's outside IDs in the draft, with the shared control of every record editor (HSA-360).
 * While a save runs, every control of the list waits: Keep, ×, the fields and Add (HSA-348).
 */
function PanelExternalIds({ panel, name, update, linkSystems, pending }: { panel: DraftPanel; name: string; update: PanelUpdate; linkSystems: Choice[]; pending: boolean }) {
  return (
    <fieldset disabled={pending} className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="mb-2 font-semibold">Outside IDs</legend>
      <ExternalIdList
        rows={panel.externalIds ?? []}
        systems={linkSystems}
        of={` of ${name}`}
        onAdd={() => update((p, newKey) => addExternalId(p, newKey("external"), linkSystems[0].id))}
        onPatch={(key, patch) => update((p) => patchExternalId(p, key, patch))}
        onRemove={(key) => update((p) => removeExternalId(p, key))}
        onKeep={(key) => update((p) => removeExternalId(p, key, false))}
      />
    </fieldset>
  );
}

/** One past change, with Undo: a trial run first, so a refusal shows here in plain words. The lyric page's History tab lists them too. */
export function ChangeItem({ line, leave, unsaved }: { line: PanelChangeLine; leave: () => void; unsaved: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string[] | null>(null);
  async function tryUndo() {
    setBusy(true);
    const messages = await undoRefusals(line.changesetId);
    setBusy(false);
    if (messages) return setRefused(messages);
    leave();
    router.push(`/admin/changes/${line.changesetId}/undo`);
  }
  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span>
          {line.when}: {line.summary} ({line.action})
        </span>
        <TextLink href={changeHref(line.changesetId)}>Change {line.changesetId}</TextLink>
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

/** The record's outside IDs (edited where the editor gives the systems, else listed), and its saved changes: a link to the History tab, or the recent changes with Undo. */
function PanelFactsView({ facts, ...props }: { facts: PanelFacts } & RecordPanelProps) {
  const { name, changesLabel, onChanges, changesHeading = "Recent changes", leave, unsaved, panel, linkSystems } = props;
  return (
    <>
      {panel?.externalIds && linkSystems ? (
        <PanelExternalIds panel={panel} name={name} update={props.update} linkSystems={linkSystems} pending={props.pending} />
      ) : (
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
      )}
      {onChanges ? (
        <button type="button" className={`${TEXT_BUTTON_CLASS} self-start`} onClick={onChanges}>
          {changesLabel}
          <span className="sr-only"> ({name}), in the History tab</span>
        </button>
      ) : (
        <div className="flex flex-col gap-2">
          <h4 className="font-semibold">{changesHeading}</h4>
          {facts.changes.length === 0 ? (
            <p>No changes saved yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {facts.changes.map((line) => (
                <ChangeItem key={line.changesetId} line={line} leave={leave ?? (() => {})} unsaved={unsaved ?? false} />
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

/**
 * The record panel (HSA-337): one component for the show, each set, the opened row and each
 * entry. Notes and mentions go into the editor's draft and save with the rest. Outside links are
 * listed. The record's saved changes, with Undo, are in the show editor's History tab, which the
 * panel's "Changes to this …" link opens filtered to the record (HSA-357); the lyric page lists them here.
 */
export function RecordPanel(props: RecordPanelProps) {
  const { panel, facts, name } = props;
  if (!panel) return <p>Save {name} first: notes and mentions hang from a saved record.</p>;
  return (
    <div className="flex flex-col gap-4">
      <PanelNotes {...props} panel={panel} />
      <PanelMentions {...props} panel={panel} />
      {facts ? <PanelFactsView {...props} facts={facts} /> : null}
    </div>
  );
}
