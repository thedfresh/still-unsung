"use client";

import { RecordPicker } from "@/components/admin/record-picker";
import { NEW_RECORD_ID, typedName } from "@/lib/records/new-records";
import { isAbsentAt, setAbsent } from "@/lib/shows/draft-lineup";
import type { ShowDraft } from "@/lib/shows/edit-edits";
import { CERTAINTY, Choices } from "./choice-select";
import { CHOICE, CHOICE_INPUT, FIELD, INPUT, markClass, MarkWord, SECTION_CARD, useEditor } from "./editor-context";
import { Cite } from "./cite";
import { DateFields, FieldHint, TimeFields } from "./show-time-fields";

const STATUS = [
  ["TOOK_PLACE", "Took place"],
  ["CANCELED", "Canceled"],
  ["SPURIOUS", "Spurious (never happened)"],
  ["UNKNOWN", "Not known"],
] as const;

/**
 * The show's own fields: date and time, place and its name, billed as, band, show type, status,
 * the public mark and whether Hunter performed. They write into the draft.
 */
export function ShowFieldsForm() {
  const { doc, update, marks, showTypes } = useEditor();
  const { fields: draft, placeNames: names, placeLabel, bandLabel } = doc.show;
  const mark = marks.get("show");
  const set = (patch: Partial<ShowDraft>) => update((d) => ({ ...d, show: { ...d.show, fields: { ...d.show.fields, ...patch } } }));

  return (
    <section aria-labelledby="show-fields" className={`${SECTION_CARD} ${markClass(mark)} flex flex-col gap-3`}>
      <h2 id="show-fields" className="text-xl font-semibold">
        The show
      </h2>
      <MarkWord kind={mark} />
      <DateFields draft={draft} set={set} cite={<Cite recordKey="show" name="the show" aspect="SHOW_DATE" />} />
      <TimeFields draft={draft} set={set} cite={<Cite recordKey="show" name="the show" aspect="SHOW_TIME" />} />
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
        onNew={(text) => {
          // A place the save makes, with the typed name as its one name (HSA-335).
          const name = typedName(text);
          const placeNames = [{ id: NEW_RECORD_ID, label: name }];
          update((d) => ({ ...d, show: { ...d.show, placeNames, placeLabel: name, fields: { ...d.show.fields, placeId: NEW_RECORD_ID, placeNameId: NEW_RECORD_ID } } }));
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
      <Cite recordKey="show" name="the show" aspect="SHOW_PLACE" />
      <label className={FIELD}>
        Billed as
        <input value={draft.billedAs} aria-describedby="show-billed-hint" onChange={(e) => set({ billedAs: e.target.value })} className={INPUT} />
      </label>
      <FieldHint id="show-billed-hint">What a flyer printed, if it differs</FieldHint>
      <Cite recordKey="show" name="the show" aspect="SHOW_BILLING" context="billed as" />
      <RecordPicker
        kind="band"
        label="Band"
        value={draft.bandId === null ? null : { id: draft.bandId, label: bandLabel ?? "" }}
        emptyText="No band"
        onChange={(choice) => update((d) => ({ ...d, show: { ...d.show, bandLabel: choice?.label ?? null, fields: { ...d.show.fields, bandId: choice?.id ?? null } } }))}
        // A band the save makes, with the typed name (HSA-335).
        onNew={(text) => update((d) => ({ ...d, show: { ...d.show, bandLabel: typedName(text), fields: { ...d.show.fields, bandId: NEW_RECORD_ID } } }))}
      />
      <label className={FIELD}>
        Show type
        <select
          value={draft.showTypeId}
          onChange={(e) => {
            const id = Number(e.target.value);
            const label = showTypes.find((type) => type.id === id)?.label ?? null;
            update((d) => ({ ...d, show: { ...d.show, showTypeLabel: label, fields: { ...d.show.fields, showTypeId: id } } }));
          }}
          className={INPUT}
        >
          {showTypes.map((type) => (
            <option key={type.id} value={type.id}>
              {type.label}
            </option>
          ))}
        </select>
      </label>
      <Choices label="Status" options={STATUS} value={draft.status} onChange={(status) => set({ status })} />
      <Cite recordKey="show" name="the show" aspect="SHOW_STATUS" />
      <label className={CHOICE}>
        <input type="checkbox" className={CHOICE_INPUT} checked={draft.publicMark} onChange={(e) => set({ publicMark: e.target.checked })} />
        Public: readers can see this show on the site
      </label>
      <HunterFields draft={draft} set={set} />
    </section>
  );
}

/**
 * "Did Hunter perform": no is Hunter's absent entry in the lineup for the show (item 127), the
 * same entry the lineup section marks, so the two always agree. How sure writes item 65.
 */
function HunterFields({ draft, set }: { draft: ShowDraft; set: (patch: Partial<ShowDraft>) => void }) {
  const { doc, update, pending, hunter } = useEditor();
  if (!hunter) return <p>Did Hunter perform: the archive has no person record for Robert Hunter yet.</p>;
  const absent = isAbsentAt(doc, "show", hunter.id);
  const choose = (performed: boolean) => update((d) => setAbsent(d, "show", hunter, !performed));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-semibold">Did Hunter perform?</legend>
      <Cite recordKey="show" name="the show" aspect="SHOW_HUNTER_PERFORMED" />
      <div className="flex flex-wrap gap-4">
        <label className={CHOICE}>
          <input type="radio" name="hunter-performed" className={CHOICE_INPUT} disabled={pending} checked={!absent} onChange={() => choose(true)} />
          Yes
        </label>
        <label className={CHOICE}>
          <input type="radio" name="hunter-performed" className={CHOICE_INPUT} disabled={pending} checked={absent} onChange={() => choose(false)} />
          No
        </label>
      </div>
      <p>No marks Hunter absent in the lineup for the show. The show page then says &ldquo;Hunter did not perform at this show&rdquo;, and the show is not counted in the totals.</p>
      <Choices label="How sure about Hunter's part" options={CERTAINTY} value={draft.hunterCertainty} onChange={(hunterCertainty) => set({ hunterCertainty })} />
    </fieldset>
  );
}
