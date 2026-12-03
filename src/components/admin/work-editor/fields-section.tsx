"use client";

import { RecordPicker } from "@/components/admin/record-picker";
import type { WorkEditData, WorkFields } from "@/lib/works/edit-types";
import { CARD, CERTAINTIES, CheckField, choiceOptions, SelectField, Section, TextField } from "./controls";
import type { EditorProps } from "./editor-props";

const DELIVERIES: Array<[string, string]> = [
  ["", "None"],
  ["SUNG", "Sung"],
  ["SUNG_A_CAPPELLA", "Sung a cappella"],
  ["PLAYED", "Played"],
  ["SPOKEN", "Spoken"],
  ["RECORDING_PLAYED", "Recording played"],
];

function Basics({ fields, data, set }: { fields: WorkFields; data: WorkEditData; set: (patch: Partial<WorkFields>) => void }) {
  return (
    <div className={CARD}>
      <TextField label="Title" value={fields.title} onChange={(title) => set({ title })} />
      <SelectField
        label="Title status"
        value={fields.titleStatus}
        onChange={(titleStatus) => set({ titleStatus })}
        options={[
          ["KNOWN", "Known"],
          ["WORKING_TITLE", "Working title"],
        ]}
      />
      <SelectField label="Kind" value={String(fields.workKindId)} onChange={(v) => set({ workKindId: Number(v) })} options={choiceOptions(data.workKinds)} />
      <SelectField label="Default delivery" value={fields.defaultDelivery} onChange={(defaultDelivery) => set({ defaultDelivery })} options={DELIVERIES} />
      <CheckField label="Traditional: no author is known" checked={fields.traditional} onChange={(traditional) => set({ traditional })} />
      <SelectField
        label="Display version"
        value={fields.displayVersionId === null ? "" : String(fields.displayVersionId)}
        onChange={(v) => set({ displayVersionId: v === "" ? null : Number(v) })}
        options={[["", "None"], ...choiceOptions(data.versions)]}
      />
    </div>
  );
}

function WrittenFor({ fields, set }: { fields: WorkFields; set: (patch: Partial<WorkFields>) => void }) {
  return (
    <div className={CARD}>
      <p>Written for a band or a person, not both.</p>
      <RecordPicker
        kind="band"
        label="Band"
        emptyText="No band"
        value={fields.writtenForBandId === null ? null : { id: fields.writtenForBandId, label: fields.writtenForBandLabel }}
        onChange={(choice) => set({ writtenForBandId: choice?.id ?? null, writtenForBandLabel: choice?.label ?? "" })}
      />
      <RecordPicker
        kind="person"
        label="Person"
        emptyText="No person"
        value={fields.writtenForPersonId === null ? null : { id: fields.writtenForPersonId, label: fields.writtenForPersonLabel }}
        onChange={(choice) => set({ writtenForPersonId: choice?.id ?? null, writtenForPersonLabel: choice?.label ?? "" })}
      />
      <SelectField label="How sure is it" value={fields.writtenForCertainty} onChange={(writtenForCertainty) => set({ writtenForCertainty })} options={CERTAINTIES} />
    </div>
  );
}

function When({ fields, set }: { fields: WorkFields; set: (patch: Partial<WorkFields>) => void }) {
  const date = fields.date;
  const setDate = (patch: Partial<typeof date>) => set({ date: { ...date, ...patch } });
  return (
    <div className={CARD}>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label="Year written" value={date.year} inputMode="numeric" onChange={(year) => setDate({ year })} />
        <TextField label="Month written" value={date.month} inputMode="numeric" onChange={(month) => setDate({ month })} />
        <TextField label="Day written" value={date.day} inputMode="numeric" onChange={(day) => setDate({ day })} />
        <TextField label="End year" value={date.endYear} inputMode="numeric" onChange={(endYear) => setDate({ endYear })} />
        <TextField label="End month" value={date.endMonth} inputMode="numeric" onChange={(endMonth) => setDate({ endMonth })} />
        <TextField label="End day" value={date.endDay} inputMode="numeric" onChange={(endDay) => setDate({ endDay })} />
      </div>
      <TextField label="Date as written" value={date.asWritten} onChange={(asWritten) => setDate({ asWritten })} />
      <SelectField label="How sure is the date" value={date.certainty} onChange={(certainty) => setDate({ certainty })} options={CERTAINTIES} />
      <RecordPicker
        kind="place"
        label="Place written"
        emptyText="No place"
        value={fields.placeWrittenId === null ? null : { id: fields.placeWrittenId, label: fields.placeWrittenLabel }}
        onChange={(choice) => set({ placeWrittenId: choice?.id ?? null, placeWrittenLabel: choice?.label ?? "" })}
      />
      <TextField label="Time written" value={fields.timeWritten} onChange={(timeWritten) => set({ timeWritten })} />
    </div>
  );
}

/** The work's own fields: title, kind, who it was written for, and when and where. */
export function FieldsSection({ draft, update, data }: EditorProps) {
  const set = (patch: Partial<WorkFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  return (
    <>
      <Section id="fields" title="The work">
        <Basics fields={draft.fields} data={data} set={set} />
      </Section>
      <Section id="written-for" title="Written for">
        <WrittenFor fields={draft.fields} set={set} />
      </Section>
      <Section id="when-where" title="When and where it was written">
        <When fields={draft.fields} set={set} />
      </Section>
    </>
  );
}
