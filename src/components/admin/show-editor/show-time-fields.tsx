"use client";

import type { ReactNode } from "react";
import { Line, LineHint } from "@/components/admin/ui/compact";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, COMPACT_INPUT_CLASS } from "@/components/admin/ui/styles";
import type { DateBox } from "@/lib/partial-date";
import { datePreview } from "@/lib/shows/draft-show";
import type { ShowDraft } from "@/lib/shows/edit-edits";
import { HowSure } from "@/components/admin/ui/fact-line";
import { CERTAINTY } from "@/lib/certainty";

// When the show was: its date and its time. They write into the draft through `set`.

/** The doubt a "not certain" tick offers. A stored "not known" stays offered while it is the value. */
const DOUBT = CERTAINTY.filter(([value]) => value === "PROBABLE" || value === "POSSIBLE");
const doubtsFor = (value: string) => (value === "UNKNOWN" ? CERTAINTY.filter(([v]) => v !== "CONFIRMED") : DOUBT);

type Patch = (patch: Partial<ShowDraft>) => void;

/** An input that fills what its line leaves, so the cite mark after it stays on the line. */
const GROW = `${COMPACT_INPUT_CLASS} w-0 min-w-24 flex-1`;

/**
 * The one date box with its cite mark, its live preview, "as written" and the "date not certain"
 * tick with how sure (S8). The new-show form of the show list uses it too, with no cite mark (HSA-347).
 */
export function DateFields({ draft, set, cite = null }: { draft: DateBox; set: (patch: Partial<DateBox>) => void; cite?: ReactNode }) {
  const preview = datePreview(draft);
  const uncertain = draft.dateCertainty !== "CONFIRMED";
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="sr-only">Date</legend>
      <Line
        label="Date"
        htmlFor="show-date-box"
        wideHint hint={
          <>
            <LineHint id="show-date-hint">1980-02-04, 1980-02, 1980, or 1980-02-04 to 1980-02-06; empty when not known</LineHint>
            <p id="show-date-preview" role="status" className={`text-small ${"error" in preview ? "text-danger" : "text-body"}`}>
              {"error" in preview ? preview.error : `On the page: ${preview.text}`}
            </p>
          </>
        }
      >
        <input id="show-date-box" value={draft.date} onChange={(e) => set({ date: e.target.value })} aria-describedby="show-date-hint show-date-preview" className={GROW} />
        {cite}
      </Line>
      <Line label="How the source words the date (optional)" htmlFor="show-date-written">
        <input id="show-date-written" value={draft.dateAsWritten} onChange={(e) => set({ dateAsWritten: e.target.value })} className={`${COMPACT_INPUT_CLASS} w-full`} />
      </Line>
      <Line label="">
        <label className={COMPACT_CHOICE_CLASS}>
          <input type="checkbox" className={COMPACT_CHOICE_INPUT_CLASS} checked={uncertain} onChange={(e) => set({ dateCertainty: e.target.checked ? "PROBABLE" : "CONFIRMED" })} />
          Date not certain
        </label>
        {uncertain ? <HowSure fact="the date" options={doubtsFor(draft.dateCertainty)} value={draft.dateCertainty} onChange={(dateCertainty) => set({ dateCertainty })} /> : null}
      </Line>
    </fieldset>
  );
}

/** The time label with its cite mark, the scheduled time with how sure, and the order on the date (item 95, amended). */
export function TimeFields({ draft, set, cite }: { draft: ShowDraft; set: Patch; cite: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="sr-only">Time</legend>
      <Line label="Time label" htmlFor="show-time-label" wideHint hint={<LineHint id="show-time-label-hint">As the source states it: Afternoon, Early, Late, Midnight, or other words</LineHint>}>
        <input id="show-time-label" value={draft.timeLabel} list="show-time-labels" aria-describedby="show-time-label-hint" onChange={(e) => set({ timeLabel: e.target.value })} className={GROW} />
        <datalist id="show-time-labels">
          {["Afternoon", "Early", "Late", "Midnight"].map((label) => (
            <option key={label} value={label} />
          ))}
        </datalist>
        {cite}
      </Line>
      <Line
        label="Scheduled time"
        htmlFor="show-time"
        wideHint hint={
          <>
            <LineHint id="show-time-hint">20:30; empty when not known</LineHint>
            <LineHint>A page shows the time only when it is confirmed. A possible time only puts the show in order on its date.</LineHint>
          </>
        }
      >
        <input id="show-time" value={draft.scheduledTime} inputMode="numeric" aria-describedby="show-time-hint" onChange={(e) => set({ scheduledTime: e.target.value })} className={`${COMPACT_INPUT_CLASS} w-14`} />
        {draft.scheduledTime.trim() !== "" ? <HowSure fact="the time" value={draft.scheduledTimeCertainty} onChange={(scheduledTimeCertainty) => set({ scheduledTimeCertainty })} /> : null}
      </Line>
      <Line
        label="Order on the date"
        htmlFor="show-order"
        wideHint hint={
          <>
            <LineHint id="show-order-hint">1, 2, 3; empty when not needed</LineHint>
            <LineHint>Needed when another show on the same date has the same time, or no time. Then each show on that date needs a different number.</LineHint>
          </>
        }
      >
        <input id="show-order" value={draft.orderOnDate} inputMode="numeric" aria-describedby="show-order-hint" onChange={(e) => set({ orderOnDate: e.target.value })} className={`${COMPACT_INPUT_CLASS} w-12`} />
      </Line>
    </fieldset>
  );
}
