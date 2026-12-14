"use client";

import { useRef, useState, type ReactNode } from "react";
import { CopiedStatus, useCopy } from "@/components/admin/copy-button";
import type { CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { SAVE_BAR_ROOM } from "@/components/admin/save-bar";
import { RecordHeader, type RecordMenu } from "@/components/admin/ui/record-header";
import { HIT } from "@/components/admin/ui/styles";
import { WorkSwitch } from "@/components/admin/ui/work-switch";
import { stepsLabel } from "@/lib/admin-index";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { IndexSteps } from "@/lib/data/index-steps";
import { recordReference } from "@/lib/data/labels/agent-reference";
import { CardSections } from "./controls";
import { RecordDelete } from "./record-delete";
import { RecordMerge } from "./record-merge";
import { WHOLE_RECORD_CITE_ID, WholeCiteHandle } from "./record-cite";

/** One section of the jump bar: the ID of the section's heading, and the short words on its link. */
export interface JumpSection {
  id: string;
  label: string;
}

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
  sections: JumpSection[];
  recent?: RecentEvidence[];
  /** The line after a merge into this record. */
  merged?: ReactNode;
}

const JUMP = `${HIT} inline-flex h-9 shrink-0 items-center rounded-pill border border-line bg-paper px-3 text-small font-medium text-body hover:border-ink hover:bg-surface`;

/** Scroll to an element of the record pane. The pane scrolls, not the page. */
function jumpTo(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({ block: "start" });
}

/** The jump bar: one row, which scrolls sideways when the sections do not fit. */
function JumpBar({ sections }: { sections: JumpSection[] }) {
  if (sections.length === 0) return null;
  return (
    <nav aria-label="Sections of this record" className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1">
      {sections.map((section) => (
        <a
          key={section.id}
          href={`#${section.id}`}
          className={JUMP}
          onClick={(event) => {
            event.preventDefault();
            jumpTo(section.id);
          }}
        >
          {section.label}
        </a>
      ))}
    </nav>
  );
}

interface Props {
  head: RecordHead;
  /** True while the draft has unsaved changes: the previous and next links wait. */
  unsaved: boolean;
  /** True while a save or the review is open: the cards are read-only, so a save applies what was sent. */
  locked: boolean;
  /** The kept-draft note, the save's problems and the like, under the header. */
  notices: ReactNode;
  children: ReactNode;
}

/**
 * The frame of every catalogue record's editor (HSA-437): the one record header (HSA-516) with
 * the jump bar of the record's sections, and the sections as cards: one column on an iPad, two
 * from 1400 px. The header sticks to the top of the record pane while the cards scroll. The save
 * bar is the editor form's (`SaveBar`), fixed at the foot of the window; `SAVE_BAR_ROOM` keeps it
 * off the last card.
 */
export function RecordFrame({ head, unsaved, locked, notices, children }: Props) {
  const [open, setOpen] = useState<"merge" | "delete" | null>(null);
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
            jumpTo(WHOLE_RECORD_CITE_ID);
            cite.current?.cite();
          },
          publicHref: head.publicHref,
          // A catalogue record's history is its own changes: one item, not two.
          onHistory: () => jumpTo("record-changes"),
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
        tools={head.lyricsHref && id !== undefined ? <WorkSwitch workHref={`${head.listPath}/${id}`} lyricsHref={head.lyricsHref} current="work" /> : null}
        steps={
          head.steps && head.navNoun
            ? { ...head.steps, label: stepsLabel(head.listPath), noun: head.navNoun, waits: unsaved ? "Save or discard your changes first." : null }
            : null
        }
        menu={menu}
      >
        <JumpBar sections={head.sections} />
      </RecordHeader>
      <div className={`flex flex-col gap-4 px-4 pt-4 sm:px-6 ${SAVE_BAR_ROOM}`}>
        {head.merged}
        {notices}
        {id === undefined ? null : <p className="text-small text-muted">One save is one change on the Changes page, with its evidence. You can undo it there.</p>}
        <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
          <WholeCiteHandle.Provider value={cite}>
            <CardSections value>
              <div className="grid grid-cols-1 items-start gap-4 min-[1400px]:grid-cols-2">{children}</div>
            </CardSections>
          </WholeCiteHandle.Provider>
        </fieldset>
      </div>
      {/* The reviews open from the ⋯ menu, in the shared modal; each reads its plan as it opens. */}
      {open === "merge" && id !== undefined ? <RecordMerge fromMenu type={head.type} id={id} noun={head.noun} listPath={head.listPath} recent={head.recent ?? []} onClosed={close} /> : null}
      {open === "delete" && id !== undefined ? <RecordDelete fromMenu type={head.type} id={id} noun={head.noun} listPath={head.listPath} recent={head.recent ?? []} onClosed={close} /> : null}
    </div>
  );
}
