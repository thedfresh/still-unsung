"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { CopiedStatus, useCopy } from "@/components/admin/copy-button";
import { SAVE_BAR_ROOM } from "@/components/admin/save-bar";
import { TrashIcon } from "@/components/admin/ui/icon-action";
import { NeighbourLinks, type Neighbour } from "@/components/admin/ui/neighbour-links";
import { RowMenu, type MenuItem } from "@/components/admin/ui/row-menu";
import { BUTTON_CLASS, HIT } from "@/components/admin/ui/styles";
import { SMALL_HEADING } from "@/components/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { recordReference } from "@/lib/data/labels/agent-reference";
import { CardSections } from "./controls";
import { RecordDelete } from "./record-delete";
import { RecordMerge } from "./record-merge";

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
  /** The pills under the name, made by the counting and wording modules. */
  pills: string[];
  /** The record type of the save and the merge ("Work"), the noun ("work"), and the list's path. */
  type: string;
  noun: string;
  listPath: string;
  /** The stored record's ID. A new record has none: the header then has no ⋯ menu, History or previous and next links (HSA-449). */
  id?: number;
  /** The name of the previous and next links, and the records they open. */
  navLabel?: string;
  /** What the links call the record: a work is a "song" there. */
  navNoun?: string;
  previous?: Neighbour | null;
  next?: Neighbour | null;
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

/** The Work / Lyrics switch of a work's header: "Lyrics" is a link to the lyric page. */
function WorkSwitch({ lyricsHref }: { lyricsHref: string }) {
  return (
    <nav aria-label="Work or lyrics" className="flex shrink-0 items-center rounded-control border-2 border-muted p-0.5 text-small font-semibold">
      <span aria-current="page" className={`${HIT} inline-flex h-9 items-center rounded-control bg-ink px-3 text-paper`}>
        Work
      </span>
      <Link href={lyricsHref} className={`${HIT} inline-flex h-9 items-center rounded-control px-3 text-body hover:bg-surface`}>
        Lyrics
      </Link>
    </nav>
  );
}

/** The ⋯ menu: Copy reference, Public page, Changes to this record, Merge into another …, Delete this …. */
function RecordMenu({ head, id, onMerge, onDelete }: { head: RecordHead; id: number; onMerge: () => void; onDelete: () => void }) {
  const { said, copy } = useCopy();
  const items: MenuItem[] = [
    { label: "Copy reference", onSelect: () => copy(recordReference(head.type, id)) },
    ...(head.publicHref ? [{ label: "Public page", onSelect: () => void window.open(head.publicHref ?? "", "_blank", "noopener") }] : []),
    { label: "Changes to this record", onSelect: () => jumpTo("record-changes") },
    { label: `Merge into another ${head.noun}…`, onSelect: onMerge },
    { label: `Delete this ${head.noun}…`, onSelect: onDelete, danger: { icon: <TrashIcon /> } },
  ];
  return (
    <span className="flex shrink-0 items-center gap-1">
      <RowMenu label={`More for this ${head.noun}`} items={items}>
        <span aria-hidden="true">⋯</span>
      </RowMenu>
      <CopiedStatus said={said} />
    </span>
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
 * The frame of every catalogue record's editor (HSA-437): a header (the kind, the name in the
 * serif, pills, previous and next, History and the ⋯ menu), a jump bar with the record's sections,
 * and the sections as cards: one column on an iPad, two from 1400 px. The header and the jump bar
 * stick to the top of the record pane while the cards scroll. The save bar is the editor form's
 * (`SaveBar`), fixed at the foot of the window; `SAVE_BAR_ROOM` keeps it off the last card.
 */
export function RecordFrame({ head, unsaved, locked, notices, children }: Props) {
  const [open, setOpen] = useState<"merge" | "delete" | null>(null);
  const { id } = head;
  const close = () => setOpen(null);
  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-20 flex flex-col gap-1 border-b border-line bg-paper px-4 pb-2 pt-2 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className={SMALL_HEADING}>{head.kind}</p>
              <ul aria-label="Facts" className="flex flex-wrap gap-2">
                {head.pills.map((pill) => (
                  <li key={pill} className="inline-flex items-center rounded-pill border border-line bg-surface px-3 py-0.5 text-small font-medium text-body">
                    {pill}
                  </li>
                ))}
              </ul>
            </div>
            <h1 className="truncate font-display text-section font-semibold text-ink" title={head.name}>
              {id === undefined ? null : <span className="sr-only">Edit </span>}
              {head.name}
            </h1>
          </div>
          {head.lyricsHref ? <WorkSwitch lyricsHref={head.lyricsHref} /> : null}
          {/* The note that the links wait wraps under them, so a narrow window never scrolls sideways. */}
          {head.navLabel && head.navNoun ? (
            <div className="min-w-0 max-w-full">
              <NeighbourLinks
                label={head.navLabel}
                noun={head.navNoun}
                previous={head.previous ?? null}
                next={head.next ?? null}
                waits={unsaved ? "Save or discard your changes first." : null}
                wordClass="split:max-xl:hidden"
              />
            </div>
          ) : null}
          {id === undefined ? null : (
            <>
              <button type="button" className={`${BUTTON_CLASS.secondary} shrink-0`} onClick={() => jumpTo("record-changes")}>
                History
              </button>
              <RecordMenu head={head} id={id} onMerge={() => setOpen("merge")} onDelete={() => setOpen("delete")} />
            </>
          )}
        </div>
        {/* One row: it scrolls sideways when the sections do not fit. */}
        {head.sections.length > 0 ? (
          <nav aria-label="Sections of this record" className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1">
            {head.sections.map((section) => (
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
        ) : null}
      </div>
      <div className={`flex flex-col gap-4 px-4 pt-4 sm:px-6 ${SAVE_BAR_ROOM}`}>
        {head.merged}
        {notices}
        {id === undefined ? null : <p className="text-small text-muted">One save is one change on the Changes page, with its evidence. You can undo it there.</p>}
        <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
          <CardSections value>
            <div className="grid grid-cols-1 items-start gap-4 min-[1400px]:grid-cols-2">{children}</div>
          </CardSections>
        </fieldset>
      </div>
      {/* The reviews open from the ⋯ menu, in the shared modal; each reads its plan as it opens. */}
      {open === "merge" && id !== undefined ? <RecordMerge fromMenu type={head.type} id={id} noun={head.noun} listPath={head.listPath} recent={head.recent ?? []} onClosed={close} /> : null}
      {open === "delete" && id !== undefined ? <RecordDelete fromMenu type={head.type} id={id} noun={head.noun} listPath={head.listPath} recent={head.recent ?? []} onClosed={close} /> : null}
    </div>
  );
}
