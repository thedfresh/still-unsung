"use client";

import { useEffect, useRef, useState } from "react";
import { ChangeDot, changedRowClass, DropLine, LIFTED_ROW } from "@/components/admin/ui/list-row";
import { liftedStyle } from "@/components/admin/ui/pointer-drag";
import { ListButton } from "@/components/admin/record-editor/controls";
import { BADGE_CLASS } from "@/components/admin/ui/styles";
import type { DraftDoc, DraftSegment } from "@/lib/shows/draft";
import { bandMembersAt } from "@/lib/shows/draft-inherited";
import { segmentNameWords } from "@/lib/data/wording";
import { liveSets } from "@/lib/shows/draft-moves";
import { chooseNewWork, chooseTalk, chooseUnknownSong } from "@/lib/shows/draft-rows";
import { rowMark, rowState, rowTags } from "@/lib/shows/setlist-row";
import { CITED_FACTS } from "@/lib/citations/cite";
import { RecordCite } from "./cite";
import { BUTTON, markClass, MarkWord, proposedClass, ProposedWord, useEditor } from "./editor-context";
import { RowLead, RowTail, SegueSwitch } from "./row-controls";
import { CiteCount, RowTags } from "./row-chips";
import { useRowTools } from "./row-tools";
import { SEGMENT_PANEL_ID } from "./segment-panel";
import { newWorkButtonId, TitleField } from "./title-field";

interface Props {
  setKey: string;
  segment: DraftSegment;
  number: string;
}

/** The three ways to settle a title that no work has: New work, Talk, or Unknown song. */
function NotInCatalogue({ setKey, segment, name }: { setKey: string; segment: DraftSegment; name: string }) {
  const { update, focus, pending } = useEditor();
  const choose = (change: (doc: DraftDoc) => DraftDoc) => {
    focus.request(segment.key);
    update(change);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2" role="group" aria-label={`${name} is not in the catalogue`}>
      <span className={BADGE_CLASS.warning}>Not in the catalogue</span>
      <ListButton id={newWorkButtonId(segment.key)} label="New work" words={`New work from the title of ${name}`} disabled={pending} onClick={() => choose((d) => chooseNewWork(d, setKey, segment.key))} />
      <button type="button" disabled={pending} className={BUTTON} aria-label={`Talk: ${name} is a spoken segment with no work`} onClick={() => choose((d) => chooseTalk(d, setKey, segment.key))}>
        Talk
      </button>
      <button type="button" disabled={pending} className={BUTTON} aria-label={`Unknown song: ${name} is a song with no work`} onClick={() => choose((d) => chooseUnknownSong(d, setKey, segment.key))}>
        Unknown song
      </button>
    </div>
  );
}

/** The row's number: a button that opens the row in the segment panel, so the keyboard reaches it too. */
function RowNumber({ number, name, selected, onOpen }: { number: string; name: string; selected: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Details of ${name}`}
      aria-expanded={selected}
      aria-controls={SEGMENT_PANEL_ID}
      className="inline-flex h-7 w-8 shrink-0 items-center justify-end rounded-control text-small font-semibold tabular-nums hover:bg-surface focus-visible:outline-2"
      onClick={onOpen}
    >
      {number}.
    </button>
  );
}

/**
 * The one line of a setlist row (HSA-533): a grid of four cells, 44 px high, so the row with its
 * border stays under 48 px. The lead (handle, tick box, number), the title in `minmax(0,1fr)`, the
 * facts and tools, and the segue switch in its own cell at the end. Nothing in the title's cell
 * keeps its width: a long title gives way and ends in "…".
 */
export const ROW_LINE = "grid h-11 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-1 pl-1 pr-1";

/**
 * One segment of a set (HSA-503): one line. Every row shows the handle, the tick box, its number,
 * its title, the tags of what differs from the default, and the segue switch (HSA-533). A click or
 * the focus selects the row and opens it in the segment panel. Only the selected row shows ↑ and ↓
 * (HSA-528) and the ⋯ menu. A row is also a place to drop a dragged row: the gold line shows
 * where. A row that differs from the saved show has the unsaved fill and a green dot, from the
 * draft's marks.
 */
export function SegmentRow({ setKey, segment, number }: Props) {
  const { doc, marks, onlyMoved, proposed, lineupBands, hunter } = useEditor();
  const tools = useRowTools();
  const selected = tools.open === segment.key;
  const lifted = tools.drag?.key === segment.key ? tools.drag : null;
  const dropSide = tools.drag?.over?.key === segment.key ? tools.drag.over.side : null;
  const article = useRef<HTMLElement>(null);
  // The selected row comes into view in the setlist column, when ‹ › in the panel moved to it.
  useEffect(() => {
    if (selected) article.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  // "Cite this row" from the row's menu: the row's cite form. Closed, the focus goes back to the row's menu button.
  const [citing, setCiting] = useState(false);
  const closeCite = () => {
    setCiting(false);
    requestAnimationFrame(() => article.current?.querySelector<HTMLButtonElement>("button[aria-haspopup=menu]")?.focus());
  };
  // A change to the row's words sung (HSA-534) or to its citations (HSA-539) marks the row too.
  const mark = rowMark(segment, marks, "changed", doc.panels[segment.key]?.citations);
  // The row the user moved says "moved"; the rows it only shifted have no mark (HSA-528).
  const shown = mark === "changed" && onlyMoved.has(segment.key) ? "moved" : mark;
  const offer = proposed.marks.get(segment.key);
  const name = segmentNameWords(number, segment.workLabel, liveSets(doc).findIndex((set) => set.key === setKey) + 1);
  const tags = rowTags(segment, new Set(bandMembersAt(doc, lineupBands, setKey).members.map((member) => member.personId)), hunter?.id ?? null);
  const select = () => {
    if (!selected) tools.openRow(segment.key);
  };
  return (
    <li id={`segment-${segment.key}`} className="relative list-none">
      {dropSide ? <DropLine side={dropSide} edge /> : null}
      <article
        ref={article}
        aria-label={name}
        aria-current={selected ? "true" : undefined}
        data-setlist-drop=""
        data-drop-key={segment.key}
        data-set-key={setKey}
        data-change={shown && shown !== "removed" ? shown : undefined}
        style={lifted ? liftedStyle(lifted.dy) : undefined}
        className={`group/row min-w-0 rounded-card border shadow-card ${mark && mark !== "removed" ? changedRowClass(mark) : "bg-paper"} ${selected ? "border-ink ring-1 ring-ink" : "border-line"} ${mark === "removed" ? markClass(mark) : ""} ${proposedClass(offer, mark)} ${lifted ? LIFTED_ROW : ""}`}
        // Focus on a tag does not select the row: the selected row folds its tags, so the tag would go
        // before its click arrives. The tag's click opens the row at the tag's card.
        onFocus={(event) => {
          if (!(event.target instanceof Element && event.target.closest("[data-row-tags]"))) select();
        }}
        onClick={select}
      >
        {/* One line, never wrapped (HSA-533): the title's cell gives way first and its text ends in "…". */}
        <div data-row-line="" className={ROW_LINE}>
          <span className="flex items-center gap-x-1">
            <RowLead segment={segment} name={name} />
            <RowNumber number={number} name={name} selected={selected} onOpen={() => tools.openRow(segment.key)} />
          </span>
          <TitleField setKey={setKey} segment={segment} name={name} />
          <span className="flex min-w-0 items-center gap-x-1">
            <RowTags name={name} tags={tags} compact={selected} onOpen={(group) => tools.openRow(segment.key, group)} />
            <ProposedWord kind={offer} />
            <CiteCount recordKey={segment.key} />
            {mark === "removed" ? <MarkWord kind={mark} /> : <ChangeDot mark={shown} />}
            {selected ? <RowTail segment={segment} setKey={setKey} name={name} onCite={() => setCiting(true)} /> : null}
          </span>
          <SegueSwitch segment={segment} setKey={setKey} name={name} />
        </div>
        {citing ? <RecordCite recordKey={segment.key} name={name} aspects={CITED_FACTS.segment} onClose={closeCite} /> : null}
        {rowState(segment) === "unresolved" ? <NotInCatalogue setKey={setKey} segment={segment} name={name} /> : null}
      </article>
    </li>
  );
}
