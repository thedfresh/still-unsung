"use client";

import { useId } from "react";
import { CheckField } from "@/components/admin/record-editor/controls";
import { Line, LineHint } from "@/components/admin/ui/compact";
import { TAPE_KNOWN_LABEL, TAPES_KNOWN_HEADING } from "@/lib/data/wording/tapes-wanted";
import { Card } from "@/components/admin/ui/record-shell";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, COMPACT_INPUT_CLASS } from "@/components/admin/ui/styles";
import { TextEditor } from "@/components/admin/ui/text-editor";
import { setTapeWant, tapeWantOf } from "@/lib/shows/draft-tape-want";
import { automaticWords, TAPE_WANT_CHOICES, type TapeWantShowFacts } from "@/lib/shows/tapes-wanted";
import { markClass, MarkWord, useEditor } from "./editor-context";

/**
 * "Tapes we're looking for" (HSA-628), a card of "About this show": whether the tapes page lists
 * the show (Automatic, Always list it, Never list it), with the line that says what Automatic does
 * now; the check box "A tape is known to exist" (HSA-646); the private reason of a manual choice;
 * and the public note under the show's row on the page. Every change goes into the show's one draft; an empty entry is not stored.
 * `facts`: what the rule reads of the stored show.
 */
export function TapesWantedCard({ facts }: { facts: TapeWantShowFacts | undefined }) {
  const { doc, update, pending, marks } = useEditor();
  const ids = useId();
  const value = tapeWantOf(doc);
  const key = (doc.tapeWants ?? [])[0]?.key;
  const mark = key ? marks.get(key) : undefined;
  return (
    <Card id="tapes-wanted" title="Tapes we're looking for" kind="played">
      <div className={`${markClass(mark)} flex min-w-0 flex-col gap-3`}>
        {mark ? <MarkWord kind={mark} /> : null}
        <div role="radiogroup" aria-labelledby={`${ids}-choice`}>
          <Line label="On the tapes page" labelId={`${ids}-choice`} wideHint hint={facts ? <LineHint id={`${ids}-auto`}>Automatic now: {automaticWords(facts, value.tapeKnown)}</LineHint> : null}>
            {TAPE_WANT_CHOICES.map(([choice, words]) => (
              <label key={choice} className={COMPACT_CHOICE_CLASS}>
                <input
                  type="radio"
                  name={`${ids}-choice`}
                  className={COMPACT_CHOICE_INPUT_CLASS}
                  disabled={pending}
                  checked={value.choice === choice}
                  aria-describedby={choice === "AUTOMATIC" && facts ? `${ids}-auto` : undefined}
                  onChange={() => update((d) => setTapeWant(d, { choice }))}
                />
                {words}
              </label>
            ))}
          </Line>
        </div>
        <Line label="" hint={<LineHint id={`${ids}-known-hint`}>{`Lists the show under "${TAPES_KNOWN_HEADING}" until it has a recording. "Never list it" still wins.`}</LineHint>} wideHint>
          <CheckField compact label={TAPE_KNOWN_LABEL} checked={value.tapeKnown} disabled={pending} onChange={(tapeKnown) => update((d) => setTapeWant(d, { tapeKnown }))} />
        </Line>
        {value.choice === "AUTOMATIC" ? null : (
          <Line label="Reason" htmlFor={`${ids}-reason`} hint={<LineHint id={`${ids}-reason-hint`}>Private: only the admin and the agent server see it.</LineHint>}>
            <input
              id={`${ids}-reason`}
              value={value.reason}
              disabled={pending}
              aria-describedby={`${ids}-reason-hint`}
              onChange={(e) => update((d) => setTapeWant(d, { reason: e.target.value }))}
              className={`${COMPACT_INPUT_CLASS} w-0 min-w-24 flex-1`}
            />
          </Line>
        )}
        <TextEditor
          label="Note on the tapes page"
          value={value.note}
          rows={3}
          toolbar
          disabled={pending}
          hint="Public: it shows under the show's row on the tapes page."
          onChange={(note) => update((d) => setTapeWant(d, { note }))}
        />
      </div>
    </Card>
  );
}
