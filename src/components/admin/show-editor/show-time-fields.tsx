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

/** The hint of a field, set in small text under its control and read with it. */
export function FieldHint({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="editor-hint text-small font-normal text-muted">
      {children}
    </p>
  );
}

/** The one date box, its live preview, "as written" and the "date not certain" tick (S8). */
export function DateFields({ draft, set, cite }: { draft: ShowDraft; set: Patch; cite: ReactNode }) {
  const preview = datePreview(draft);
  const uncertain = draft.dateCertainty !== "CONFIRMED";
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-semibold">Date</legend>
      {cite}
      <label className={FIELD}>
        Date
        <input value={draft.date} onChange={(e) => set({ date: e.target.value })} aria-describedby="show-date-hint show-date-preview" className={`${INPUT} max-w-sm`} />
      </label>
      <FieldHint id="show-date-hint">1980-02-04, 1980-02, 1980, or 1980-02-04 to 1980-02-06; empty when not known</FieldHint>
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
        Time label
        <input value={draft.timeLabel} list="show-time-labels" aria-describedby="show-time-label-hint" onChange={(e) => set({ timeLabel: e.target.value })} className={`${INPUT} max-w-sm`} />
        <datalist id="show-time-labels">
          {["Afternoon", "Early", "Late", "Midnight"].map((label) => (
            <option key={label} value={label} />
          ))}
        </datalist>
      </label>
      <FieldHint id="show-time-label-hint">As the source states it: Afternoon, Early, Late, Midnight, or other words</FieldHint>
      <div className="flex flex-wrap gap-3">
        <label className={FIELD}>
          Scheduled time
          <input value={draft.scheduledTime} inputMode="numeric" aria-describedby="show-time-hint" onChange={(e) => set({ scheduledTime: e.target.value })} className={`${INPUT} max-w-32`} />
        </label>
        {draft.scheduledTime.trim() !== "" ? (
          <Choices label="How sure is the time" options={CERTAINTY} value={draft.scheduledTimeCertainty} onChange={(scheduledTimeCertainty) => set({ scheduledTimeCertainty })} />
        ) : null}
      </div>
      <FieldHint id="show-time-hint">20:30; empty when not known</FieldHint>
      <p>A page shows the time only when it is confirmed. A possible time only puts the show in order on its date.</p>
      <label className={FIELD}>
        Order on the date
        <input value={draft.orderOnDate} inputMode="numeric" aria-describedby="show-order-hint" onChange={(e) => set({ orderOnDate: e.target.value })} className={`${INPUT} max-w-24`} />
      </label>
      <FieldHint id="show-order-hint">1, 2, 3; empty when not needed</FieldHint>
      <p>Needed when another show on the same date has the same time, or no time. Then each show on that date needs a different number.</p>
    </fieldset>
  );
}
