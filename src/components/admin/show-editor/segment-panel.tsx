"use client";

import { useEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { ButtonLink } from "@/components/admin/ui/components";
import { CloseButton } from "@/components/admin/ui/close-button";
import { Card } from "@/components/admin/ui/record-shell";
import { HINT_CLASS } from "@/components/admin/ui/styles";
import { SMALL_HEADING } from "@/components/ui/styles";
import { segmentNameWords } from "@/lib/data/wording";
import type { IndexStep, IndexSteps } from "@/lib/data/index-steps";
import { numberSegments, type DraftDoc, type DraftSegment } from "@/lib/shows/draft";
import { bandMembersAt } from "@/lib/shows/draft-inherited";
import { liveSets, setOfRow } from "@/lib/shows/draft-moves";
import { lastRowHref, panelRowKeys, panelSteps, panelSummaries, PANEL_GROUP_IDS, stepWorkOf } from "@/lib/shows/segment-panel";
import { BUTTON, useEditor } from "./editor-context";
import { RecordFooter } from "./record-footer";
import { useRowTools } from "./row-tools";
import { HowItWasPlayed, SpokenBy, TheWords, useSetValues } from "./segment-played";
import { TheWork, WordsSources } from "./segment-what";
import { SegmentWho } from "./segment-who";
import { SegmentWords } from "./segment-words";
import { ShowPanel } from "./show-panel";
import { useWorkPassages } from "./use-work-passages";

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
}

/**
 * The segment panel (HSA-503): the one place to edit a setlist row, in the record shell's panel
 * (HSA-533). The row opens here from the show's setlist or from a song's performances (`?work=`);
 * ‹ › steps through the list the user came from. Its cards: Words sung, How, Who, and Notes and
 * citations. Every change goes into the show's one draft.
 */
export function SegmentPanel({ steps, onLeave }: Props) {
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
  return <OpenPanel box={box} {...open} steps={steps} onLeave={onLeave} />;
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

function OpenPanel({ box, segment, setKey, name, steps, onLeave }: Props & { box: RefObject<HTMLElement | null>; name: string; segment: DraftSegment; setKey: string }) {
  const { doc, lineupBands, hunter } = useEditor();
  const tools = useRowTools();
  const set = useSetValues(setKey, segment.key);
  const read = useWorkPassages(segment.values.workId);
  const passages = read?.passages ?? null;
  // A row of the song steps through the song's rows and on to its other shows; any other row, through the setlist.
  const stepWork = stepWorkOf(doc, segment.key, tools.fromWork);
  const stepsHere = panelSteps(doc, segment.key, stepWork);
  const noun = stepWork === null ? "row" : "performance";
  const summaries = panelSummaries(doc, segment, new Set(bandMembersAt(doc, lineupBands, setKey).members.map((member) => member.personId)), hunter?.id ?? null);
  const close = () => {
    tools.openRow(null);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`#segment-${CSS.escape(segment.key)} button[aria-controls=${SEGMENT_PANEL_ID}]`)?.focus());
  };
  // Escape closes the panel, but not while a field, a picker or a menu inside it takes the key.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, select, textarea, [role=combobox], [role=menu], [role=dialog]")) return;
    close();
  };
  const where = stepsHere.position > 0 ? `${noun === "row" ? "Row" : "Performance"} ${stepsHere.position} of ${stepsHere.count}${noun === "row" ? "" : " in this show"}` : null;
  return (
    <section ref={box} id={SEGMENT_PANEL_ID} aria-labelledby="segment-panel-title" onKeyDown={onKeyDown} className="relative flex min-w-0 flex-col gap-2 pb-6 pt-1 [--line-label:6.25rem]">
      <CloseButton title={`the details of ${name}`} onClose={close} />
      <div className="flex flex-col gap-1 pr-12">
        <p className={SMALL_HEADING}>Segment details{where ? ` · ${where}` : ""}</p>
        <h2 id="segment-panel-title" className="text-lg font-semibold text-ink">
          {name}
        </h2>
        <nav aria-label={noun === "row" ? "Rows of this setlist" : "Performances of this song"} className="flex flex-wrap items-center gap-2">
          <Step word="Previous" rowKey={stepsHere.previous} show={stepWork === null ? null : steps.previous} noun={noun} onRow={(key) => tools.openRow(key)} onLeave={onLeave} />
          <Step word="Next" rowKey={stepsHere.next} show={stepWork === null ? null : steps.next} noun={noun} onRow={(key) => tools.openRow(key)} onLeave={onLeave} />
        </nav>
      </div>
      <TheWork setKey={setKey} segment={segment} name={name} />
      {/* The panel's open cards (HSA-533), each with its summary in the heading strip; HSA-534 restyles them. */}
      <div className="flex flex-col gap-3">
        <Card id={PANEL_GROUP_IDS.words} title="Words sung" kind="words" note={summaries.words}>
          <WordsSources setKey={setKey} segment={segment} name={name} />
          {/* HSA-372: what was sung: the variants used, the passages covered and the renditions. */}
          <SegmentWords setKey={setKey} segment={segment} name={name} passages={passages} motifs={read?.motifs ?? []} />
          <TheWords setKey={setKey} segment={segment} name={name} />
        </Card>
        <Card id={PANEL_GROUP_IDS.how} title="How" kind="played" note={summaries.how}>
          <HowItWasPlayed setKey={setKey} segment={segment} name={name} />
        </Card>
        <Card id={PANEL_GROUP_IDS.who} title="Who" kind="played" note={summaries.who}>
          <SpokenBy setKey={setKey} segment={segment} name={name} />
          <SegmentWho setKey={setKey} segment={segment} name={name} passages={passages} />
        </Card>
        <Card id={PANEL_GROUP_IDS.notes} title="Notes and citations" kind="notes" note={summaries.notes}>
          <ShowPanel recordKey={segment.key} name={name} changesLabel="Changes to this row" />
          {/* The row's public mark and page text (HSA-351). */}
          <RecordFooter name={name} value={segment.values} onChange={set} />
        </Card>
      </div>
    </section>
  );
}
