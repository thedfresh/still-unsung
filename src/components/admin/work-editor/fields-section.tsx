"use client";

import { CheckField, choiceOptions, DateFields, fieldPaths, SelectField, Section, SlugField, TextField, useFieldBox } from "@/components/admin/record-editor/controls";
import { ChoicePicker } from "@/components/admin/ui/choice-picker";
import { HowSure } from "@/components/admin/ui/fact-line";
import type { ReactNode } from "react";
import { DraftCiteMark, useNewPerson, WholeRecordCite } from "@/components/admin/record-editor/record-cite";
import { workPeopleOf } from "@/lib/works/work-edits";
import { RecordPicker } from "@/components/admin/record-picker";
import { NEW_RECORD_ID, typedName } from "@/lib/records/new-records";
import type { WorkEditData, WorkFields } from "@/lib/works/edit-types";
import type { EditorProps } from "./editor-props";
import { summaryWords } from "@/lib/data/wording/record-groups";

const DELIVERIES: Array<[string, string]> = [
  ["", "None"],
  ["SUNG", "Sung"],
  ["SUNG_A_CAPPELLA", "Sung a cappella"],
  ["PLAYED", "Played"],
  ["SPOKEN", "Spoken"],
  ["RECORDING_PLAYED", "Recording played"],
];

function Basics({ fields, data, set, cite }: { fields: WorkFields; data: WorkEditData; set: (patch: Partial<WorkFields>) => void; cite: ReactNode }) {
  return (
    <div className={useFieldBox()}>
      {cite}
      <TextField label="Title" value={fields.title} onChange={(title) => set({ title })} />
      <SlugField value={fields.slug ?? ""} onChange={(slug) => set({ slug })} />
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
      {/* No "+ New": a version is made in the work's versions on the lyric page. */}
      <ChoicePicker
        label="Display version"
        word="version"
        value={fields.displayVersionId === null ? null : String(fields.displayVersionId)}
        choices={data.versions.map((v) => ({ key: String(v.id), label: v.label }))}
        emptyText="None"
        onPick={(key) => set({ displayVersionId: key === null ? null : Number(key) })}
      />
    </div>
  );
}

function WrittenFor({ fields, set, onNewPerson }: { fields: WorkFields; set: (patch: Partial<WorkFields>) => void; onNewPerson: (name: string) => void }) {
  return (
    <div className={useFieldBox()}>
      <p>Written for a band or a person, not both.</p>
      <RecordPicker
        kind="band"
        label="Band"
        emptyText="No band"
        value={fields.writtenForBandId === null ? null : { id: fields.writtenForBandId, label: fields.writtenForBandLabel }}
        onChange={(choice) => set({ writtenForBandId: choice?.id ?? null, writtenForBandLabel: choice?.label ?? "" })}
        onNew={(name) => set({ writtenForBandId: NEW_RECORD_ID, writtenForBandLabel: typedName(name) })}
      />
      <RecordPicker
        kind="person"
        label="Person"
        emptyText="No person"
        value={fields.writtenForPersonId === null ? null : { id: fields.writtenForPersonId, label: fields.writtenForPersonLabel }}
        onChange={(choice) => set({ writtenForPersonId: choice?.id ?? null, writtenForPersonLabel: choice?.label ?? "" })}
        onNew={onNewPerson}
      />
      <div>
        <HowSure fact="who it was written for" value={fields.writtenForCertainty} onChange={(writtenForCertainty) => set({ writtenForCertainty })} />
      </div>
    </div>
  );
}

function When({ fields, set, cite }: { fields: WorkFields; set: (patch: Partial<WorkFields>) => void; cite: ReactNode }) {
  return (
    <div className={useFieldBox()}>
      <DateFields date={fields.date} onChange={(date) => set({ date })} />
      <p className="flex flex-wrap items-center gap-2">
        <span>Sources of the date</span>
        {cite}
      </p>
      <RecordPicker
        kind="place"
        label="Place written"
        emptyText="No place"
        value={fields.placeWrittenId === null ? null : { id: fields.placeWrittenId, label: fields.placeWrittenLabel }}
        onChange={(choice) => set({ placeWrittenId: choice?.id ?? null, placeWrittenLabel: choice?.label ?? "" })}
        onNew={(name) => set({ placeWrittenId: NEW_RECORD_ID, placeWrittenLabel: typedName(name) })}
      />
      <TextField label="Time written" value={fields.timeWritten} onChange={(timeWritten) => set({ timeWritten })} />
    </div>
  );
}

/** The work's own fields: title, kind, who it was written for, and when and where. */
export function FieldsSection({ draft, update, data }: EditorProps) {
  const set = (patch: Partial<WorkFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  const newPerson = useNewPerson();
  // A person made here is one with the same typed name in a credit (item 152, HSA-513).
  const makePerson = (name: string) =>
    update((d) => {
      const person = newPerson(name, workPeopleOf(d));
      return { ...d, fields: { ...d.fields, writtenForPersonId: person.id, writtenForPersonLabel: person.label } };
    });
  const { fields } = draft;
  const kind = data.workKinds.find((choice) => choice.id === fields.workKindId)?.label;
  const date = fields.date.asWritten || [fields.date.year, fields.date.endYear].filter(Boolean).join("–");
  return (
    <>
      {/* The work's citations are the whole work's and its date's: a change to one marks both groups. */}
      <Section
        id="fields"
        title="The work"
        summary={summaryWords([fields.title, kind, fields.traditional ? "traditional" : null])}
        changes={["citations", ...fieldPaths("title", "slug", "titleStatus", "workKindId", "defaultDelivery", "traditional", "displayVersionId")]}
      >
        <Basics fields={draft.fields} data={data} set={set} cite={<WholeRecordCite noun="work" draft={draft} update={update} />} />
      </Section>
      <Section
        id="written-for"
        title="Written for"
        summary={summaryWords([fields.writtenForBandLabel, fields.writtenForPersonLabel])}
        changes={fieldPaths("writtenForBandId", "writtenForBandLabel", "writtenForPersonId", "writtenForPersonLabel", "writtenForCertainty")}
      >
        <WrittenFor fields={draft.fields} set={set} onNewPerson={makePerson} />
      </Section>
      <Section
        id="when-where"
        title="When and where it was written"
        summary={summaryWords([date, fields.placeWrittenLabel, fields.timeWritten])}
        changes={["citations", ...fieldPaths("date", "placeWrittenId", "placeWrittenLabel", "timeWritten")]}
      >
        <When fields={draft.fields} set={set} cite={<DraftCiteMark name="the work" aspect="WORK_DATE" draft={draft} update={update} />} />
      </Section>
    </>
  );
}
