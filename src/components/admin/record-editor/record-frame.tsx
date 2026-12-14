"use client";

import { useRef, useState, type ReactNode } from "react";
import { CopiedStatus, useCopy } from "@/components/admin/copy-button";
import type { CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { SAVE_BAR_ROOM } from "@/components/admin/save-bar";
import { Modal } from "@/components/admin/ui/modal";
import { RecordHeader, type RecordMenu } from "@/components/admin/ui/record-header";
import { GroupsStartOpen, revealInGroup } from "@/components/admin/ui/record-group";
import { WorkSwitch } from "@/components/admin/ui/work-switch";
import { stepsLabel } from "@/lib/admin-index";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { IndexSteps } from "@/lib/data/index-steps";
import { recordReference } from "@/lib/data/labels/agent-reference";
import type { ChangeLine } from "@/lib/records/edit-types";
import { CardSections } from "./controls";
import { ChangeList } from "./facts-section";
import { RecordDelete } from "./record-delete";
import { RecordMerge } from "./record-merge";
import { WHOLE_RECORD_CITE_ID, WholeCiteHandle } from "./record-cite";

/**
 * What the page tells the frame of one catalogue record (HSA-437). All plain values, except the
 * line after a merge, which the server draws.
 */
export interface RecordHead {
  /** The kind in the small line above the name: "Work · Song". */
  kind: string;
  name: string;
  /** The pills beside the kind, made by the counting and wording modules. */
  pills: string[];
  /** The band's colour classes, on a band's header (HSA-516). */
  stripe?: string;
  /** The record type of the save and the merge ("Work"), the noun ("work"), and the list's path. */
  type: string;
  noun: string;
  listPath: string;
  /** The stored record's ID. A new record has none: the header then has no ⋯ menu or previous and next links (HSA-449). */
  id?: number;
  /** What the previous and next links call the record: a work is a "song" there. */
  navNoun?: string;
  /** The records before and after this one in the index it was opened from (HSA-516). */
  steps?: IndexSteps;
  /** The public page, or null when readers do not see the record. */
  publicHref: string | null;
  /** A work's lyric page: the "Lyrics" side of the Work / Lyrics switch. */
  lyricsHref?: string;
  /** The record's past changes: the ⋯ menu's History opens them (HSA-517). */
  changes?: ChangeLine[];
  recent?: RecentEvidence[];
  /** The line after a merge into this record. */
  merged?: ReactNode;
}

/**
 * The parts of a stored record's head that every editor reads the same way: its ID, the previous
 * and next records, the public page, the past changes, the recent evidence and the merged line.
 */
export function storedHead(
  data: { id: number; publicHref: string | null; changes: ChangeLine[] },
  page: { steps?: IndexSteps; recent: RecentEvidence[]; merged?: ReactNode },
): Pick<RecordHead, "id" | "steps" | "publicHref" | "changes" | "recent" | "merged"> {
  return { id: data.id, steps: page.steps, publicHref: data.publicHref, changes: data.changes, recent: page.recent, merged: page.merged };
}

interface Props {
  head: RecordHead;
  /** True while the draft has unsaved changes: the previous and next links wait. */
  unsaved: boolean;
  /** True while a save or the review is open: the groups are read-only, so a save applies what was sent. */
  locked: boolean;
  /** The kept-draft note, the save's problems and the like, under the header. */
  notices: ReactNode;
  children: ReactNode;
}

/** Why the header's links wait: Back, previous and next. */
const UNSAVED_WAITS = "Save or discard your changes first.";

/** Open the group that holds an element and bring the element into view, once the group has drawn. */
function revealById(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  revealInGroup(target);
  requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
}

/**
 * The frame of every catalogue record's editor (HSA-437): the one record header (HSA-516) and the
 * record's groups in one column (HSA-517). Each group starts as a one-line summary; a new record's
 * groups start open. The header sticks to the top of the record pane, which is the record's one
 * scroll. The save bar is the editor form's (`SaveBar`), fixed at the foot of the window;
 * `SAVE_BAR_ROOM` keeps it off the last group. History opens from the ⋯ menu, in the modal.
 */
export function RecordFrame({ head, unsaved, locked, notices, children }: Props) {
  const [open, setOpen] = useState<"merge" | "delete" | "history" | null>(null);
  const { said, copy } = useCopy();
  const cite = useRef<CiteMarkHandle>(null);
  const { id } = head;
  const close = () => setOpen(null);
  const menu: RecordMenu | null =
    id === undefined
      ? null
      : {
          noun: head.noun,
          onCite: () => {
            revealById(WHOLE_RECORD_CITE_ID);
            cite.current?.cite();
          },
          publicHref: head.publicHref,
          // A catalogue record's history is its own changes: one item, not two.
          onHistory: head.changes ? () => setOpen("history") : undefined,
          more: [{ label: "Copy reference", onSelect: () => copy(recordReference(head.type, id)) }],
          onMerge: () => setOpen("merge"),
          onDelete: () => setOpen("delete"),
          status: <CopiedStatus said={said} />,
        };
  return (
    <div className="flex min-h-full flex-col">
      <RecordHeader
        sticky
        kind={head.kind}
        name={head.name}
        editing={id !== undefined}
        stripe={head.stripe}
        pills={head.pills}
        waits={unsaved ? UNSAVED_WAITS : null}
        tools={head.lyricsHref && id !== undefined ? <WorkSwitch workHref={`${head.listPath}/${id}`} lyricsHref={head.lyricsHref} current="work" /> : null}
        steps={
          head.steps && head.navNoun
            ? { ...head.steps, label: stepsLabel(head.listPath), noun: head.navNoun, waits: unsaved ? UNSAVED_WAITS : null }
            : null
        }
        menu={menu}
      />
      <div className={`flex flex-col gap-4 px-4 pt-4 sm:px-6 ${SAVE_BAR_ROOM}`}>
        {head.merged}
        {notices}
        {id === undefined ? null : <p className="text-small text-muted">One save is one change on the Changes page, with its evidence. You can undo it there.</p>}
        <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
          <WholeCiteHandle.Provider value={cite}>
            <CardSections value>
              <GroupsStartOpen value={id === undefined}>
                <div className="flex max-w-5xl flex-col [--line-label:10rem]">{children}</div>
              </GroupsStartOpen>
            </CardSections>
          </WholeCiteHandle.Provider>
        </fieldset>
      </div>
      {/* The reviews open from the ⋯ menu, in the shared modal; each reads its plan as it opens. */}
      {open === "merge" && id !== undefined ? <RecordMerge fromMenu type={head.type} id={id} noun={head.noun} listPath={head.listPath} recent={head.recent ?? []} onClosed={close} /> : null}
      {open === "delete" && id !== undefined ? <RecordDelete fromMenu type={head.type} id={id} noun={head.noun} listPath={head.listPath} recent={head.recent ?? []} onClosed={close} /> : null}
      {open === "history" && head.changes ? (
        <Modal title={`History of this ${head.noun}`} onClose={close}>
          <ChangeList changes={head.changes} />
        </Modal>
      ) : null}
    </div>
  );
}
