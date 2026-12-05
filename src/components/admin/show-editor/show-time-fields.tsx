"use client";

import type { ReactNode } from "react";
import { datePreview } from "@/lib/shows/draft-show";
import type { ShowDraft } from "@/lib/shows/edit-edits";
import { CERTAINTY, Choices } from "./choice-select";
import { CHOICE, CHOICE_INPUT, FIELD, INPUT } from "./editor-context";

// When the show was: its date and its time. They write into the draft through `set`.

/** The doubt a "not certain" tick offers. A stored "not known" stays offered while it is the value. */
const DOUBT = CERTAINTY.filter(([value]) => value === "PROBABLE" || value === "POSSIBLE");
const doubtsFor = (value: string) => (value === "UNKNOWN" ? CERTAINTY.filter(([v]) => v !== "CONFIRMED") : DOUBT);

type Patch = (patch: Partial<ShowDraft>) => void;

/** The one date box, its live preview, "as written" and the "date not certain" tick (S8). */
export function DateFields({ draft, set, cite }: { draft: ShowDraft; set: Patch; cite: ReactNode }) {
  const preview = datePreview(draft);
  const uncertain = draft.dateCertainty !== "CONFIRMED";
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-semibold">Date</legend>
      {cite}
      <label className={FIELD}>
        Date (1980-02-04, 1980-02, 1980, or 1980-02-04 to 1980-02-06; empty when not known)
        <input value={draft.date} onChange={(e) => set({ date: e.target.value })} aria-describedby="show-date-preview" className={`${INPUT} max-w-sm`} />
      </label>
      <p id="show-date-preview" role="status" className={"error" in preview ? "text-danger" : ""}>
        {"error" in preview ? preview.error : `On the page: ${preview.text}`}
      </p>
      <label className={FIELD}>
        Date as written (optional)
        <input value={draft.dateAsWritten} onChange={(e) => set({ dateAsWritten: e.target.value })} className={INPUT} />
      </label>
      <label className={CHOICE}>
        <input type="checkbox" className={CHOICE_INPUT} checked={uncertain} onChange={(e) => set({ dateCertainty: e.target.checked ? "PROBABLE" : "CONFIRMED" })} />
        Date not certain
      </label>
      {uncertain ? <Choices label="How sure is the date" options={doubtsFor(draft.dateCertainty)} value={draft.dateCertainty} onChange={(dateCertainty) => set({ dateCertainty })} /> : null}
    </fieldset>
  );
}

/** The time label, the scheduled time with how sure, and the order on the date (item 95, amended). */
export function TimeFields({ draft, set, cite }: { draft: ShowDraft; set: Patch; cite: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-semibold">Time</legend>
      {cite}
      <label className={FIELD}>
        Time label as the source states it (Afternoon, Early, Late, Midnight, or other words)
        <input value={draft.timeLabel} list="show-time-labels" onChange={(e) => set({ timeLabel: e.target.value })} className={`${INPUT} max-w-sm`} />
        <datalist id="show-time-labels">
          {["Afternoon", "Early", "Late", "Midnight"].map((label) => (
            <option key={label} value={label} />
          ))}
        </datalist>
      </label>
      <div className="flex flex-wrap gap-3">
        <label className={FIELD}>
          Scheduled time (20:30; empty when not known)
          <input value={draft.scheduledTime} inputMode="numeric" onChange={(e) => set({ scheduledTime: e.target.value })} className={`${INPUT} max-w-32`} />
        </label>
        {draft.scheduledTime.trim() !== "" ? (
          <Choices label="How sure is the time" options={CERTAINTY} value={draft.scheduledTimeCertainty} onChange={(scheduledTimeCertainty) => set({ scheduledTimeCertainty })} />
        ) : null}
      </div>
      <p>A page shows the time only when it is confirmed. A possible time only puts the show in order on its date.</p>
      <label className={FIELD}>
        Order on the date (1, 2, 3; empty when not needed)
        <input value={draft.orderOnDate} inputMode="numeric" onChange={(e) => set({ orderOnDate: e.target.value })} className={`${INPUT} max-w-24`} />
      </label>
      <p>Needed when another show on the same date has the same time, or no time. Then each show on that date needs a different number.</p>
    </fieldset>
  );
}
