"use client";

import { useState } from "react";
import { RecordLink } from "@/components/admin/ui/components";
import { BADGE_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import type { DraftDoc, DraftSegment } from "@/lib/shows/draft";
import { moveSegment, nestSegment, patchSegment, unnestSegment } from "@/lib/shows/draft-ops";
import { chooseNewWork, chooseTalk, chooseUnknownSong, toggleSegue } from "@/lib/shows/draft-rows";
import { adminHref } from "@/lib/record-links";
import { chipsOf, lyricsLine, rowState } from "@/lib/shows/setlist-row";
import { BUTTON, markClass, MarkWord, SECTION_CARD, useEditor } from "./editor-context";
import { SegmentFields } from "./segment-fields";
import { newWorkButtonId, TitleField } from "./title-field";

/** The one-line name of a segment, for button names. */
export const segmentName = (number: string, workLabel: string | null) => `segment ${number}${workLabel ? ` ${workLabel}` : ""}`;

interface Props {
  setKey: string;
  segment: DraftSegment;
  number: string;
  depth: number;
  firstSibling: boolean;
  lastSibling: boolean;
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
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`${name} is not in the catalogue`}>
      <span className={BADGE_CLASS.warning}>Not in the catalogue</span>
      <button type="button" id={newWorkButtonId(segment.key)} disabled={pending} className={BUTTON} aria-label={`New work from the title of ${name}`} onClick={() => choose((d) => chooseNewWork(d, setKey, segment.key))}>
        New work
      </button>
      <button type="button" disabled={pending} className={BUTTON} aria-label={`Talk: ${name} is a spoken segment with no work`} onClick={() => choose((d) => chooseTalk(d, setKey, segment.key))}>
        Talk
      </button>
      <button type="button" disabled={pending} className={BUTTON} aria-label={`Unknown song: ${name} is a song with no work`} onClick={() => choose((d) => chooseUnknownSong(d, setKey, segment.key))}>
        Unknown song
      </button>
    </div>
  );
}

/** The inline form of an opened row: every field of the segment. */
function OpenedRow({ setKey, segment, name, onDone }: { setKey: string; segment: DraftSegment; name: string; onDone: () => void }) {
  const { update } = useEditor();
  const values = segment.values;
  return (
    <form
      aria-label={`Edit ${name}`}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onDone();
      }}
    >
      <SegmentFields
        draft={values}
        onChange={(next) => {
          // A work picked or cleared here, or a spoken delivery, settles the title.
          const settles = next.workId !== values.workId || (next.delivery === "SPOKEN" && values.delivery !== "SPOKEN");
          update((d) => patchSegment(d, setKey, segment.key, { values: next, ...(settles ? { typed: undefined, newWork: false, workDefaultDelivery: null } : {}) }));
        }}
        workLabel={segment.workLabel}
        onWorkLabel={(label) => update((d) => patchSegment(d, setKey, segment.key, { workLabel: label }))}
      />
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={BUTTON}>
          Done with {name}
        </button>
      </div>
    </form>
  );
}

/**
 * One segment of a set, as one row: its number, the title field, the chips for what differs from
 * the default, the segue button and, under it, the lyrics line. The move buttons and the opened
 * row (an inline form) are below. Children are indented.
 */
export function SegmentRow({ setKey, segment, number, depth, firstSibling, lastSibling, inSegue }: Props) {
  const { update, marks, pending } = useEditor();
  const [editing, setEditing] = useState(false);
  const mark = marks.get(segment.key);
  const name = segmentName(number, segment.workLabel);
  const values = segment.values;
  const state = rowState(segment);
  const chips = chipsOf(segment);
  const lyrics = lyricsLine(segment.facts?.lyrics);
  const summary = values.summary.trim();
  return (
    <li id={`segment-${segment.key}`} style={{ marginInlineStart: `${depth * 1.25}rem` }} className="list-none">
      <article className={`${SECTION_CARD} ${markClass(mark)} flex gap-2`} aria-label={name}>
        <span aria-hidden="true" data-testid="segue-bar" className={`w-1.5 shrink-0 self-stretch rounded-pill ${inSegue ? "bg-gold-darker" : "bg-transparent"}`} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-8 text-lg font-semibold">{number}.</span>
            <TitleField setKey={setKey} segment={segment} name={name} />
            <button
              type="button"
              aria-pressed={values.joinsNext}
              aria-label={`Segue: ${name} runs into the next segment`}
              disabled={pending}
              className={`${BUTTON} ${values.joinsNext ? "bg-surface ring-2 ring-gold-darker" : ""}`}
              onClick={() => update((d) => toggleSegue(d, setKey, segment.key))}
            >
              {values.joinsNext ? "Segue ›" : "Segue"}
            </button>
          </div>
          <MarkWord kind={mark} />
          {state === "unresolved" ? <NotInCatalogue setKey={setKey} segment={segment} name={name} /> : null}
          {chips.length > 0 ? (
            <ul aria-label={`Facts of ${name}`} className="flex flex-wrap gap-2">
              {chips.map((chip) => (
                <li key={chip} className={BADGE_CLASS.neutral}>
                  {chip}
                </li>
              ))}
            </ul>
          ) : null}
          {segment.values.workId !== null && segment.workLabel ? (
            <RecordLink href={adminHref("Work", segment.values.workId)}>
              Work page<span className="sr-only">: {segment.workLabel}</span>
            </RecordLink>
          ) : null}
          {summary ? <p className="whitespace-pre-wrap">{summary}</p> : null}
          {/* The "Lyrics ›" link comes with the lyrics screen. Until then the line stands alone. */}
          {lyrics ? <p className={HINT_CLASS}>{lyrics}</p> : null}
          {editing ? (
            <OpenedRow setKey={setKey} segment={segment} name={name} onDone={() => setEditing(false)} />
          ) : (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={BUTTON} onClick={() => setEditing(true)} aria-label={`Edit ${name}`}>
                Edit
              </button>
              <button type="button" className={BUTTON} disabled={pending || firstSibling} aria-label={`Move up ${name}`} onClick={() => update((d) => moveSegment(d, setKey, segment.key, -1))}>
                Up
              </button>
              <button type="button" className={BUTTON} disabled={pending || lastSibling} aria-label={`Move down ${name}`} onClick={() => update((d) => moveSegment(d, setKey, segment.key, 1))}>
                Down
              </button>
              <button type="button" className={BUTTON} disabled={pending || firstSibling} aria-label={`Nest ${name} inside the segment before it`} onClick={() => update((d) => nestSegment(d, setKey, segment.key))}>
                Nest
              </button>
              <button type="button" className={BUTTON} disabled={pending || segment.parentKey === null} aria-label={`Unnest ${name}, out of its container`} onClick={() => update((d) => unnestSegment(d, setKey, segment.key))}>
                Unnest
              </button>
            </div>
          )}
        </div>
      </article>
    </li>
  );
}
