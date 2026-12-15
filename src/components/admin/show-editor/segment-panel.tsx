"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { ButtonLink, TextLink } from "@/components/admin/ui/components";
import { CloseButton } from "@/components/admin/ui/close-button";
import { Card } from "@/components/admin/ui/record-shell";
import { HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { SMALL_HEADING } from "@/components/ui/styles";
import { citationCount } from "@/lib/citations/cite";
import { segmentNameWords } from "@/lib/data/wording";
import type { IndexStep, IndexSteps } from "@/lib/data/index-steps";
import { adminHref } from "@/lib/record-links";
import { numberSegments, type DraftDoc, type DraftSegment } from "@/lib/shows/draft";
import { liveSets, setOfRow } from "@/lib/shows/draft-moves";
import { lastRowHref, panelRowKeys, panelSteps, panelWhereWords, PANEL_GROUP_IDS, segueTarget, stepWorkOf } from "@/lib/shows/segment-panel";
import { titleText } from "@/lib/shows/setlist-row";
import { BUTTON, useEditor } from "./editor-context";
import { RecordFooter } from "./record-footer";
import { useRowTools } from "./row-tools";
import { HowItWasPlayed } from "./segment-how";
import { TheWords, useSetValues } from "./segment-played";
import { WordsVersion } from "./segment-what";
import { Citations, ShowPanel } from "./show-panel";
import { useWorkPassages } from "./use-work-passages";
import { WordsSung } from "./words-sung";

/** The id of the segment panel: a row's number button names it in `aria-controls`. */
export const SEGMENT_PANEL_ID = "segment-panel";

/** A row's name in words ("Song, row 3, set 1") and its set's key, by the row's key. */
function rowOf(doc: DraftDoc, key: string): { segment: DraftSegment; setKey: string; name: string } | null {
  const sets = liveSets(doc);
  const set = setOfRow(doc, key);
  const segment = set?.segments.find((one) => one.key === key);
  if (!set || !segment || segment.removed) return null;
  const number = numberSegments(set.segments).get(key)?.number ?? "";
  return { segment, setKey: set.key, name: segmentNameWords(number, segment.workLabel, sets.findIndex((one) => one.key === set.key) + 1) };
}

const STEP = `${BUTTON} min-h-11`;

/** One step of ‹ ›: a row of this show, or, at an end of this show's rows of a song, the show before or after in the song's list. */
function Step({ word, rowKey, show, noun, onRow, onLeave }: { word: "Previous" | "Next"; rowKey: string | null; show: IndexStep | null; noun: string; onRow: (key: string) => void; onLeave: () => void }) {
  const { doc, pending } = useEditor();
  const arrow = word === "Previous" ? "‹" : "›";
  const text = word === "Previous" ? `${arrow} ${word}` : `${word} ${arrow}`;
  const row = rowKey ? rowOf(doc, rowKey) : null;
  if (row) {
    return (
      <button type="button" className={STEP} disabled={pending} aria-label={`${word} ${noun}: ${row.name}`} title={row.name} onClick={() => onRow(row.segment.key)}>
        <span aria-hidden="true">{text}</span>
      </button>
    );
  }
  if (show) {
    // The next show of the song's list opens at its first row of the song, the previous show at its
    // last, so ‹ › walk the song's rows in order; the draft stays on the server.
    return (
      <ButtonLink href={word === "Previous" ? lastRowHref(show.href) : show.href} aria-label={`${word} ${noun}: ${show.label}`} title={show.label} onClick={onLeave}>
        <span aria-hidden="true">{text}</span>
      </ButtonLink>
    );
  }
  return (
    <span className="inline-flex min-h-11 items-center px-2 text-small text-muted">
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{word === "Previous" ? `No earlier ${noun}.` : `No later ${noun}.`}</span>
    </span>
  );
}

/** Bring the card a row's tag asked for into view, and give its heading the focus. */
function useWantedGroup(box: RefObject<HTMLElement | null>, rowKey: string) {
  const tools = useRowTools();
  const wanted = tools.wantedGroup;
  useEffect(() => {
    // A new row starts at the panel's top.
    box.current?.scrollTo?.({ top: 0 });
  }, [box, rowKey]);
  useEffect(() => {
    if (!wanted) return;
    const heading = document.getElementById(PANEL_GROUP_IDS[wanted]);
    requestAnimationFrame(() => {
      heading?.scrollIntoView({ block: "nearest" });
      heading?.focus();
    });
    tools.takeGroup();
  }, [wanted, tools]);
}

interface Props {
  /** The shows before and after this one in the index it was opened from: from a song's performances, the song's shows. */
  steps: IndexSteps;
  /** Keep the draft on the server before a step opens another show. */
  onLeave: () => void;
  /**
   * True beside a song's performance list (HSA-535): the shell's header names the performance and
   * steps through the song's performances, so the panel draws only its cards, and Escape stays.
   */
  inSong?: boolean;
}

/**
 * The segment panel (HSA-503): the one place to edit a setlist row, in the record shell's panel
 * (HSA-533). The row opens here from the show's setlist or from a song's performances (`?work=`);
 * ‹ › steps through the list the user came from. Its cards: Words sung, How, Who, and Notes and
 * citations. Every change goes into the show's one draft.
 */
export function SegmentPanel({ steps, onLeave, inSong = false }: Props) {
  const { doc } = useEditor();
  const tools = useRowTools();
  const box = useRef<HTMLElement>(null);
  const open = tools.open ? rowOf(doc, tools.open) : null;
  useWantedGroup(box, open?.segment.key ?? "");
  if (!open) {
    // Opened from a song's performances, a show whose draft has no row of the song (it was taken
    // off, or made a new work) still steps on to the song's other shows.
    const noRowOfWork = tools.fromWork !== null && panelRowKeys(doc, tools.fromWork).length === 0;
    return (
      <section id={SEGMENT_PANEL_ID} aria-label="Segment details" className="flex flex-col gap-2 py-3">
        <h2 className={SMALL_HEADING}>Segment details</h2>
        {noRowOfWork ? (
          <>
            <p className={HINT_CLASS}>This show has no row of the song now.</p>
            <ShowSteps steps={steps} onLeave={onLeave} />
          </>
        ) : (
          <p className={HINT_CLASS}>Pick a row of the setlist to see and edit its details.</p>
        )}
      </section>
    );
  }
  // Keyed by the row (HSA-539): another row starts a new panel, so an open cite form closes and cannot cite the new row.
  return <OpenPanel key={open.segment.key} box={box} {...open} steps={steps} onLeave={onLeave} inSong={inSong} />;
}

/** The song's shows before and after this one, by name, for a show with no row of the song. */
function ShowSteps({ steps, onLeave }: Props) {
  const links = [
    { word: "Previous", step: steps.previous, href: steps.previous ? lastRowHref(steps.previous.href) : "" },
    { word: "Next", step: steps.next, href: steps.next?.href ?? "" },
  ];
  return (
    <nav aria-label="Performances of this song" className="flex flex-col items-start gap-2">
      {links.map(({ word, step, href }) =>
        step ? (
          <ButtonLink key={word} href={href} onClick={onLeave}>
            {word} performance: {step.label}
          </ButtonLink>
        ) : null,
      )}
    </nav>
  );
}

/** "runs into <next title>" under the title, when the row's segue is on: the title opens that row. */
function RunsInto({ segment }: { segment: DraftSegment }) {
  const { doc } = useEditor();
  const tools = useRowTools();
  const next = segueTarget(doc, segment);
  if (!next) return null;
  return (
    <p className="text-small text-body">
      runs into{" "}
      <button type="button" className={TEXT_BUTTON_CLASS} onClick={() => tools.openRow(next.key)}>
        {titleText(next)}
      </button>
    </p>
  );
}

/** The panel's header (HSA-534): where the row is, its title with "every performance ›", the segue, and ‹ ›. */
function PanelHeader({ segment, setKey, name, steps, onLeave, onClose }: Props & { segment: DraftSegment; setKey: string; name: string; onClose: () => void }) {
  const { doc } = useEditor();
  const tools = useRowTools();
  // A row of the song steps through the song's rows and on to its other shows; any other row, through the setlist.
  const stepWork = stepWorkOf(doc, segment.key, tools.fromWork);
  const stepsHere = panelSteps(doc, segment.key, stepWork);
  const noun = stepWork === null ? "row" : "performance";
  const setNumber = liveSets(doc).findIndex((one) => one.key === setKey) + 1;
  const workHref = segment.newWork || segment.values.workId === null ? null : adminHref("Work", segment.values.workId);
  return (
    <div className="flex flex-wrap items-start gap-3 pr-12">
      <CloseButton title={`the details of ${name}`} onClose={onClose} />
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
        <p className="text-small text-muted">{panelWhereWords(stepsHere, setNumber, stepWork !== null)}</p>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
          <h2 id="segment-panel-title" className="min-w-0 text-xl font-bold text-ink">
            {titleText(segment) || name}
          </h2>
          {workHref ? (
            <TextLink href={workHref} className="text-small" onClick={onLeave}>
              every performance<span className="sr-only"> of {segment.workLabel}</span> <span aria-hidden="true">›</span>
            </TextLink>
          ) : null}
        </div>
        <RunsInto segment={segment} />
      </div>
      <nav aria-label={noun === "row" ? "Rows of this setlist" : "Performances of this song"} className="flex flex-wrap items-center gap-2">
        <Step word="Previous" rowKey={stepsHere.previous} show={stepWork === null ? null : steps.previous} noun={noun} onRow={(key) => tools.openRow(key)} onLeave={onLeave} />
        <Step word="Next" rowKey={stepsHere.next} show={stepWork === null ? null : steps.next} noun={noun} onRow={(key) => tools.openRow(key)} onLeave={onLeave} />
      </nav>
    </div>
  );
}

function OpenPanel({ box, segment, setKey, name, steps, onLeave, inSong }: Props & { box: RefObject<HTMLElement | null>; name: string; segment: DraftSegment; setKey: string }) {
  const { doc } = useEditor();
  const tools = useRowTools();
  const set = useSetValues(setKey, segment.key);
  const read = useWorkPassages(segment.values.workId);
  const passages = read?.passages ?? null;
  const [who, setWho] = useWhoOpen(segment.key);
  const close = () => {
    tools.openRow(null);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`#segment-${CSS.escape(segment.key)} button[aria-controls=${SEGMENT_PANEL_ID}]`)?.focus());
  };
  // Escape closes the panel, but not while a field, a picker or a menu inside it takes the key.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (inSong || event.key !== "Escape" || event.defaultPrevented) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, select, textarea, [role=combobox], [role=menu], [role=dialog]")) return;
    close();
  };
  return (
    <section ref={box} id={SEGMENT_PANEL_ID} aria-labelledby={inSong ? "record-panel-name" : "segment-panel-title"} onKeyDown={onKeyDown} className="relative flex min-w-0 flex-col gap-3 pb-6 pt-1 [--line-label:6.25rem]">
      {inSong ? null : <PanelHeader segment={segment} setKey={setKey} name={name} steps={steps} onLeave={onLeave} onClose={close} />}
      {/* The four open cards (HSA-534): how it was played, words sung (the largest), then notes and sources side by side. */}
      <div className="@container flex min-w-0 flex-col gap-3">
        <Card id={PANEL_GROUP_IDS.how} title="How it was played" kind="played">
          <HowItWasPlayed setKey={setKey} segment={segment} name={name} passages={passages} whoOpen={who} onWho={() => setWho(!who)} />
        </Card>
        <Card id={PANEL_GROUP_IDS.words} title="Words sung" kind="words" note={<WordsVersion setKey={setKey} segment={segment} name={name} />}>
          {/* HSA-372: what was sung: the passages, the variants used and the renditions. */}
          <WordsSung segment={segment} name={name} passages={passages} motifs={read?.motifs ?? []} />
          <TheWords setKey={setKey} segment={segment} name={name} />
        </Card>
        <div className="grid min-w-0 grid-cols-1 items-start gap-3 @min-[560px]:grid-cols-2">
          <Card id={PANEL_GROUP_IDS.notes} title="Notes" kind="notes">
            <ShowPanel recordKey={segment.key} name={name} changesLabel="Changes to this row" />
            {/* The row's public mark and page text (HSA-351). */}
            <RecordFooter name={name} value={segment.values} onChange={set} />
          </Card>
          <Card id="segment-sources" title={`Sources · ${citationCount(doc.panels[segment.key]?.citations)}`} kind="sources">
            <Citations recordKey={segment.key} name={name} />
          </Card>
        </div>
      </div>
    </section>
  );
}

/** Who played and sang, under the "Sung by" chip: closed at first, open when a row's who tag asked for it. */
function useWhoOpen(rowKey: string): [boolean, (open: boolean) => void] {
  const tools = useRowTools();
  const [open, setOpen] = useState<{ row: string; open: boolean }>({ row: rowKey, open: false });
  const asked = tools.wantedGroup === "who";
  const isOpen = asked || (open.row === rowKey && open.open);
  // The tag's ask lasts one render (`takeGroup`), so it opens the part for good: state set while rendering.
  if (asked && !(open.row === rowKey && open.open)) setOpen({ row: rowKey, open: true });
  return [isOpen, (next) => setOpen({ row: rowKey, open: next })];
}
