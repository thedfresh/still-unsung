"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { ListButton } from "@/components/admin/record-editor/controls";
import { BADGE_CLASS } from "@/components/admin/ui/styles";
import type { DraftDoc, DraftSegment } from "@/lib/shows/draft";
import { bandMembersAt } from "@/lib/shows/draft-inherited";
import { segmentNameWords } from "@/lib/data/wording";
import { liveSets } from "@/lib/shows/draft-moves";
import { chooseNewWork, chooseTalk, chooseUnknownSong, toggleSegue } from "@/lib/shows/draft-rows";
import { chipsOf, rowState } from "@/lib/shows/setlist-row";
import { CITED_FACTS } from "@/lib/citations/cite";
import { RecordCite } from "./cite";
import { BUTTON, markClass, MarkWord, proposedClass, ProposedWord, ROW_CONTROL, useEditor } from "./editor-context";
import { RowLead, RowTail } from "./row-controls";
import { CiteCount, RowChips } from "./row-chips";
import { useRowTools } from "./row-tools";
import { SegmentDetails } from "./segment-details";
import { newWorkButtonId, TitleField } from "./title-field";


/** The segue button when the row runs into the next one: at full strength, so the state shows at rest. */
const SEGUE_ON = "inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-control border border-gold-darker bg-gold-darker px-1 text-small font-semibold text-paper";

interface Props {
  setKey: string;
  segment: DraftSegment;
  number: string;
  /** The row runs into the next one, or the one before runs into it: the bar on its left shows. */
  inSegue: boolean;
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

/**
 * One segment of a set. Closed, it is one line 36 px tall (HSA-349): the handle, the tick, the
 * number, the title field, the chips for what differs from the default, "private" when readers
 * cannot see the row (HSA-351), the citation count, the
 * segue button, up, down, delete, the menu and the chevron that opens it. The opened row is under
 * the line; on a wide screen its details scroll in their own box, so the line stays above them. A
 * row is also a place to drop a dragged row: on its top half or its bottom half.
 */
export function SegmentRow({ setKey, segment, number, inSegue }: Props) {
  const { doc, update, marks, proposed, pending, lineupBands, hunter } = useEditor();
  const tools = useRowTools();
  const editing = tools.open === segment.key;
  const [hover, setHover] = useState<"before" | "after" | null>(null);
  const article = useRef<HTMLElement>(null);
  // An opened row's line goes to the top of the setlist column, with its details box below it. Where the window scrolls instead (under 900 px), the row only comes into view.
  useEffect(() => {
    if (!editing) return;
    const column = window.matchMedia("(min-width: 56.25rem)").matches;
    article.current?.scrollIntoView({ block: column ? "start" : "nearest" });
  }, [editing]);
  // "Cite the whole row…" from the row's menu: the row's cite form, under the row, without opening it.
  // Closed, the focus goes back to the row's menu button.
  const [citing, setCiting] = useState(false);
  const closeCite = () => {
    setCiting(false);
    requestAnimationFrame(() => article.current?.querySelector<HTMLButtonElement>("button[aria-haspopup=menu]")?.focus());
  };
  const mark = marks.get(segment.key);
  const offer = proposed.marks.get(segment.key);
  const name = segmentNameWords(number, segment.workLabel, liveSets(doc).findIndex((set) => set.key === setKey) + 1);
  const values = segment.values;
  const chips = chipsOf(segment, new Set(bandMembersAt(doc, lineupBands, setKey).members.map((member) => member.personId)), hunter?.id ?? null);
  return (
    <li id={`segment-${segment.key}`} className="list-none">
      <article
        ref={article}
        className={`group/row min-w-0 rounded-card border border-line bg-paper shadow-card ${markClass(mark)} ${proposedClass(offer, mark)} ${hover === "before" ? "border-t-4 border-t-gold-darker" : hover === "after" ? "border-b-4 border-b-gold-darker" : ""}`}
        aria-label={name}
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
        <div className="flex min-h-[34px] flex-wrap items-center gap-x-1 gap-y-0.5 py-0.5 pr-1">
          <span aria-hidden="true" data-testid="segue-bar" className={`w-1.5 shrink-0 self-stretch rounded-pill ${inSegue ? "bg-gold-darker" : "bg-transparent"}`} />
          <RowLead segment={segment} name={name} />
          <span className="w-8 shrink-0 text-right text-small font-semibold tabular-nums">{number}.</span>
          <TitleField setKey={setKey} segment={segment} name={name} />
          {editing ? null : <RowChips name={name} chips={chips} />}
          {editing || values.publicMark ? null : (
            <span title="Readers cannot see this row" className={`${BADGE_CLASS.private} shrink-0`}>
              private
            </span>
          )}
          <MarkWord kind={mark} />
          <ProposedWord kind={offer} />
          <CiteCount recordKey={segment.key} />
          <button
            type="button"
            aria-pressed={values.joinsNext}
            aria-label={`Segue: ${name} runs into the next segment`}
            disabled={pending}
            className={values.joinsNext ? SEGUE_ON : ROW_CONTROL}
            onClick={() => update((d) => toggleSegue(d, setKey, segment.key))}
          >
            <span aria-hidden="true">&gt;</span>
          </button>
          <RowTail segment={segment} setKey={setKey} name={name} onDetails={() => tools.openRow(segment.key)} onCite={() => setCiting(true)} />
          <button type="button" aria-expanded={editing} aria-label={`Details of ${name}`} className={ROW_CONTROL} onClick={() => tools.openRow(editing ? null : segment.key)}>
            <span aria-hidden="true">{editing ? "▾" : "▸"}</span>
          </button>
        </div>
        {citing ? <RecordCite recordKey={segment.key} name={name} aspects={CITED_FACTS.segment} onClose={closeCite} /> : null}
        {rowState(segment) === "unresolved" ? <NotInCatalogue setKey={setKey} segment={segment} name={name} /> : null}
        {editing ? <SegmentDetails setKey={setKey} segment={segment} name={name} chips={chips} onClose={() => tools.openRow(null)} /> : null}
      </article>
    </li>
  );
}
