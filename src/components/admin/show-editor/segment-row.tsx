"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { ListButton } from "@/components/admin/record-editor/controls";
import { BADGE_CLASS } from "@/components/admin/ui/styles";
import type { DraftDoc, DraftSegment } from "@/lib/shows/draft";
import { bandMembersAt } from "@/lib/shows/draft-inherited";
import { segmentNameWords } from "@/lib/data/wording";
import { liveSets } from "@/lib/shows/draft-moves";
import { chooseNewWork, chooseTalk, chooseUnknownSong } from "@/lib/shows/draft-rows";
import { rowState, rowTags } from "@/lib/shows/setlist-row";
import { CITED_FACTS } from "@/lib/citations/cite";
import { RecordCite } from "./cite";
import { BUTTON, markClass, MarkWord, proposedClass, ProposedWord, useEditor } from "./editor-context";
import { RowLead, RowTail } from "./row-controls";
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

/** Where a dragged row would land on this row: its top half or its bottom half. */
const dropSide = (event: DragEvent<HTMLElement>) => {
  const box = event.currentTarget.getBoundingClientRect();
  return event.clientY < box.top + box.height / 2 ? "before" : "after";
};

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
 * One segment of a set (HSA-503): one line of 36 px. Every row shows the handle, the tick box, its
 * number, its title and the tags of what differs from the default. A click or the focus selects the
 * row and opens it in the segment panel beside the setlist. Only the selected row shows its
 * controls: "→ segue", up, down and the ⋯ menu. A row is also a place to drop a dragged row: on
 * its top half or its bottom half.
 */
export function SegmentRow({ setKey, segment, number }: Props) {
  const { doc, marks, proposed, lineupBands, hunter } = useEditor();
  const tools = useRowTools();
  const selected = tools.open === segment.key;
  const [hover, setHover] = useState<"before" | "after" | null>(null);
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
  const mark = marks.get(segment.key);
  const offer = proposed.marks.get(segment.key);
  const name = segmentNameWords(number, segment.workLabel, liveSets(doc).findIndex((set) => set.key === setKey) + 1);
  const tags = rowTags(segment, new Set(bandMembersAt(doc, lineupBands, setKey).members.map((member) => member.personId)), hunter?.id ?? null);
  const select = () => {
    if (!selected) tools.openRow(segment.key);
  };
  return (
    <li id={`segment-${segment.key}`} className="list-none">
      <article
        ref={article}
        aria-label={name}
        aria-current={selected ? "true" : undefined}
        className={`group/row min-w-0 rounded-card border bg-paper shadow-card ${selected ? "border-ink ring-1 ring-ink" : "border-line"} ${markClass(mark)} ${proposedClass(offer, mark)} ${hover === "before" ? "border-t-4 border-t-gold-darker" : hover === "after" ? "border-b-4 border-b-gold-darker" : ""}`}
        onFocus={select}
        onClick={select}
        onDragOver={(event) => {
          if (!tools.dragging()) return;
          event.preventDefault();
          event.stopPropagation();
          setHover(dropSide(event));
        }}
        onDragEnter={(event) => {
          if (tools.dragging()) event.preventDefault();
        }}
        onDragLeave={() => setHover(null)}
        onDrop={(event) => {
          if (!tools.dragging()) return;
          event.preventDefault();
          event.stopPropagation();
          setHover(null);
          tools.dropTo({ setKey, at: { kind: dropSide(event), key: segment.key } });
        }}
      >
        <div className="flex min-h-[34px] flex-wrap items-center gap-x-1 gap-y-0.5 py-0.5 pl-1 pr-1">
          <RowLead segment={segment} name={name} />
          <RowNumber number={number} name={name} selected={selected} onOpen={() => tools.openRow(segment.key)} />
          <TitleField setKey={setKey} segment={segment} name={name} />
          {segment.values.joinsNext ? <span className="sr-only">Segue: runs into the next segment.</span> : null}
          <RowTags name={name} tags={tags} onOpen={(group) => tools.openRow(segment.key, group)} />
          <MarkWord kind={mark} />
          <ProposedWord kind={offer} />
          <CiteCount recordKey={segment.key} />
          {/* In the 420 px column the tools may wrap under the title: they keep to the right, so the ⋯ menu opens inside the column. */}
          {selected ? (
            <span className="ml-auto flex shrink-0 items-center gap-x-1">
              <RowTail segment={segment} setKey={setKey} name={name} onCite={() => setCiting(true)} />
            </span>
          ) : null}
        </div>
        {citing ? <RecordCite recordKey={segment.key} name={name} aspects={CITED_FACTS.segment} onClose={closeCite} /> : null}
        {rowState(segment) === "unresolved" ? <NotInCatalogue setKey={setKey} segment={segment} name={name} /> : null}
      </article>
    </li>
  );
}
