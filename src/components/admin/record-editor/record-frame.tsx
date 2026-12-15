"use client";

import { useRef, useState, type ReactNode } from "react";
import { BackToIndex } from "@/components/admin/back-to-index";
import { CopiedStatus, useCopy } from "@/components/admin/copy-button";
import type { CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { LabelsAbove } from "@/components/admin/ui/compact";
import { Modal } from "@/components/admin/ui/modal";
import type { RecordMenu } from "@/components/admin/ui/record-header";
import { CardGrid, RecordShell, type ShellTone } from "@/components/admin/ui/record-shell";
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
 * line after a merge, which the server draws, and a screen's own list and the panel it opens.
 */
export interface RecordHead {
  /** The kind in the small line above the name: "Song · by Robert Hunter". */
  kind: string;
  name: string;
  /** The record's short facts, made by the counting and wording modules: the list card's summary line. */
  pills: string[];
  /** The colour of the list card's header (HSA-527): a band's theme, Hunter's gold, or the sand "facts" tint. */
  tone: ShellTone;
  /** What the "About this …" row holds, in a few words: "page text, names, sources". */
  aboutNote?: string;
  /** The record type of the save and the merge ("Work"), the noun ("work"), and the list's path. */
  type: string;
  noun: string;
  listPath: string;
  /** The stored record's ID. */
  id: number;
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
  /** The screen's own list in the list card, under the About row: a song's performances (HSA-535). */
  list?: ReactNode;
  /** What the About row and the panel's context line call the record, when not its noun: a work is "this song" there. */
  aboutNoun?: string;
  /** The About row's address, when the record's address carries more (the open performance goes). */
  aboutHref?: string;
  /** A panel that a row of the list opened, in place of the record's own cards: a performance's segment panel. */
  ownPanel?: ReactNode;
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

/** The record types whose list card is 400 px wide; the others take 440 px (HSA-527). */
const NARROW_LIST = new Set(["Person", "Band", "Place"]);

interface Props {
  head: RecordHead;
  /** True while the draft has unsaved changes: the previous and next links wait. */
  unsaved: boolean;
  /** True while a save or the review is open: the cards are read-only, so a save applies what was sent. */
  locked: boolean;
  /** The kept-draft note, the save's problems and the like, at the top of the panel. */
  notices: ReactNode;
  /** The save bar, at the foot of the panel. */
  foot: ReactNode;
  children: ReactNode;
}

/** Why the header's links wait: Back, previous and next. */
const UNSAVED_WAITS = "Save or discard your changes first.";

/** Bring an element of the panel into view. */
function revealById(id: string) {
  document.getElementById(id)?.scrollIntoView({ block: "start" });
}

/**
 * The frame of every catalogue record's editor (HSA-437), in the one record shell (HSA-527): the
 * list card with the record's kind, name and summary and the "About this …" row, and the detail
 * panel with the record's cards and the save bar at its foot. A screen with a list of its own
 * (a song's performances, HSA-535) puts it under the About row; a row of it may open its own panel
 * in place of the record's cards. History opens from the ⋯ menu, in the modal.
 */
export function RecordFrame({ head, unsaved, locked, notices, foot, children }: Props) {
  const [open, setOpen] = useState<"merge" | "delete" | "history" | null>(null);
  const { said, copy } = useCopy();
  const cite = useRef<CiteMarkHandle>(null);
  const { id } = head;
  const close = () => setOpen(null);
  const waits = unsaved ? UNSAVED_WAITS : null;
  const menu: RecordMenu = {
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
  const recordHref = `${head.listPath}/${id}`;
  return (
    <>
      <RecordShell
        list={{
          kind: head.kind,
          name: head.name,
          summary: head.pills.join(" · "),
          tone: head.tone,
          back: <BackToIndex waits={waits ? "Save or discard your changes before you go back." : null} />,
          about: { noun: head.aboutNoun ?? head.noun, href: head.aboutHref ?? recordHref, note: head.aboutNote },
          // The panel shows the record's own facts unless a row of the screen's list opened its own panel.
          aboutSelected: !head.ownPanel,
          width: NARROW_LIST.has(head.type) ? "narrow" : "wide",
          children: head.list,
          // A row's panel has its own save bar: the record's unsaved changes keep theirs in the list card.
          foot:
            head.ownPanel && unsaved ? (
              <div role="group" aria-label={`Changes to this ${head.aboutNoun ?? head.noun}`} className="flex flex-col gap-1">
                <p className="text-small font-semibold text-ground-muted">Changes to this {head.aboutNoun ?? head.noun}</p>
                {foot}
              </div>
            ) : undefined,
        }}
        ownPanel={head.ownPanel}
        panel={{
          context: `About this ${head.aboutNoun ?? head.noun}`,
          name: head.name,
          tools: head.lyricsHref ? <WorkSwitch workHref={recordHref} lyricsHref={head.lyricsHref} current="work" /> : null,
          steps: head.steps && head.navNoun ? { ...head.steps, label: stepsLabel(head.listPath), noun: head.navNoun, waits } : null,
          menu,
          foot,
          children: (
            <>
              {head.merged}
              {notices}
              <p className="text-small text-ground-muted">One save is one change on the Changes page, with its evidence. You can undo it there.</p>
              <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
                <WholeCiteHandle.Provider value={cite}>
                  <CardSections value>
                    <LabelsAbove value>
                      <CardGrid>{children}</CardGrid>
                    </LabelsAbove>
                  </CardSections>
                </WholeCiteHandle.Provider>
              </fieldset>
            </>
          ),
        }}
      />
      {/* The reviews open from the ⋯ menu, in the shared modal; each reads its plan as it opens. */}
      {open === "merge" ? <RecordMerge fromMenu type={head.type} id={id} noun={head.noun} listPath={head.listPath} recent={head.recent ?? []} onClosed={close} /> : null}
      {open === "delete" ? <RecordDelete fromMenu type={head.type} id={id} noun={head.noun} listPath={head.listPath} recent={head.recent ?? []} onClosed={close} /> : null}
      {open === "history" && head.changes ? (
        <Modal title={`History of this ${head.noun}`} onClose={close}>
          <ChangeList changes={head.changes} />
        </Modal>
      ) : null}
    </>
  );
}
