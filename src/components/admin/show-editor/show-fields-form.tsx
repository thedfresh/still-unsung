"use client";

import { RecordPicker } from "@/components/admin/record-picker";
import type { ShowDraft } from "@/lib/shows/edit-edits";
import { FIELD, INPUT, markClass, MarkWord, SECTION_CARD, useEditor } from "./editor-context";

const STATUS = [
  ["TOOK_PLACE", "Took place"],
  ["CANCELED", "Canceled"],
  ["SPURIOUS", "Spurious (never happened)"],
  ["UNKNOWN", "Not known"],
] as const;

/** The show's own fields: date, place and its name, band, billed as, status. They write into the draft. */
export function ShowFieldsForm() {
  const { doc, update, marks } = useEditor();
  const { fields: draft, placeNames: names, placeLabel, bandLabel } = doc.show;
  const mark = marks.get("show");
  const set = (patch: Partial<ShowDraft>) => update((d) => ({ ...d, show: { ...d.show, fields: { ...d.show.fields, ...patch } } }));

  return (
    <section aria-labelledby="show-fields" className={`${SECTION_CARD} ${markClass(mark)} flex flex-col gap-3`}>
      <h2 id="show-fields" className="text-xl font-semibold">
        The show
      </h2>
      <MarkWord kind={mark} />
      <fieldset className="flex flex-col gap-2">
        <legend className="font-semibold">Date (leave out what is not known)</legend>
        <div className="flex flex-wrap gap-3">
          <label className={FIELD}>
            Year
            <input inputMode="numeric" value={draft.year} onChange={(e) => set({ year: e.target.value })} className={`${INPUT} max-w-24`} />
          </label>
          <label className={FIELD}>
            Month
            <input inputMode="numeric" value={draft.month} onChange={(e) => set({ month: e.target.value })} className={`${INPUT} max-w-20`} />
          </label>
          <label className={FIELD}>
            Day
            <input inputMode="numeric" value={draft.day} onChange={(e) => set({ day: e.target.value })} className={`${INPUT} max-w-20`} />
          </label>
        </div>
        <label className={FIELD}>
          Date as written (optional)
          <input value={draft.dateAsWritten} onChange={(e) => set({ dateAsWritten: e.target.value })} className={INPUT} />
        </label>
      </fieldset>
      <RecordPicker
        kind="place"
        label="Place"
        value={draft.placeId === null ? null : { id: draft.placeId, label: placeLabel ?? "" }}
        emptyText="No place"
        onChange={(choice) => {
          if (!choice) {
            update((d) => ({ ...d, show: { ...d.show, placeNames: [], placeLabel: null, fields: { ...d.show.fields, placeId: null, placeNameId: null } } }));
            return;
          }
          // A new place starts with its latest name (item 81).
          const list = choice.names ?? [];
          update((d) => ({
            ...d,
            show: { ...d.show, placeNames: list, placeLabel: choice.label, fields: { ...d.show.fields, placeId: choice.id, placeNameId: list.at(-1)?.id ?? null } },
          }));
        }}
      />
      {draft.placeId !== null ? (
        <label className={FIELD}>
          Place name used by this show
          <select
            value={draft.placeNameId ?? ""}
            onChange={(e) => set({ placeNameId: e.target.value === "" ? null : Number(e.target.value) })}
            className={INPUT}
          >
            {names.map((name) => (
              <option key={name.id} value={name.id}>
                {name.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className={FIELD}>
        Billed as (what a flyer printed, if it differs)
        <input value={draft.billedAs} onChange={(e) => set({ billedAs: e.target.value })} className={INPUT} />
      </label>
      <RecordPicker
        kind="band"
        label="Band"
        value={draft.bandId === null ? null : { id: draft.bandId, label: bandLabel ?? "" }}
        emptyText="No band"
        onChange={(choice) => update((d) => ({ ...d, show: { ...d.show, bandLabel: choice?.label ?? null, fields: { ...d.show.fields, bandId: choice?.id ?? null } } }))}
      />
      <label className={FIELD}>
        Status
        <select value={draft.status} onChange={(e) => set({ status: e.target.value })} className={INPUT}>
          {STATUS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
