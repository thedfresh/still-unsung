"use client";

import { CARD, Section, TextField, type Update } from "@/components/admin/record-editor/controls";
import { RecordEditor, type RecordEditorProps } from "@/components/admin/record-editor/record-editor";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { InstrumentChecks } from "@/components/admin/record-editor/instrument-checks";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { OtherNamesSection } from "@/components/admin/record-editor/text-list-section";
import type { PersonDraft, PersonEditData, PersonFields } from "@/lib/people/edit-types";
import { buildPersonEdits } from "@/lib/people/person-edits";

interface Props {
  draft: PersonDraft;
  update: Update<PersonDraft>;
  data: PersonEditData;
}

function Basics({ draft, update, data }: Props) {
  const set = (patch: Partial<PersonFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  const { fields } = draft;
  return (
    <>
      <Section id="fields" title="The person">
        <div className={CARD}>
          <TextField label="Name" value={fields.name} onChange={(name) => set({ name })} />
          <TextField label="First name" value={fields.firstName} onChange={(firstName) => set({ firstName })} />
          <TextField label="Last name" value={fields.lastName} onChange={(lastName) => set({ lastName })} />
          <TextField
            label="Key"
            value={fields.key}
            onChange={(key) => set({ key })}
            hint={data.isHunter ? "This is Robert Hunter's key. It cannot change: the counting rules and the import find him by it." : "A short key such as bill-gallagher. Search finds a person by it."}
          />
          <TextField label="Email (private)" value={fields.email} onChange={(email) => set({ email })} hint="Only admins see it." />
        </div>
      </Section>
      <OtherNamesSection draft={draft} update={update} />
    </>
  );
}

function Instruments({ draft, update, data }: Props) {
  return (
    <Section id="instruments" title="Default instruments">
      <div className={CARD}>
        <p>An aid when a lineup is entered. A lineup can name other instruments.</p>
        <InstrumentChecks
          legend="Instruments"
          choices={data.instrumentChoices}
          picks={draft.instruments}
          stored={data.draft.instruments}
          onChange={(instruments) => update((d) => ({ ...d, instruments }))}
        />
      </div>
    </Section>
  );
}

/** The person editor. */
export function PersonEditor(props: RecordEditorProps<PersonEditData>) {
  const { data } = props;
  return (
    <RecordEditor kind="person" {...props} build={(rev, base, work) => buildPersonEdits(data.id, rev, base, work)}>
      {(sections) => (
        <>
          <Basics {...sections} />
          <Instruments {...sections} />
          <PanelSections {...sections} />
          <FactsSection data={data} record="person">
            <FactList label="Bands (edit the members on the band)" items={data.bands.map((band) => band.line)} empty="Not a member of a band." />
            <FactList label="Where the person appears" items={data.appearances} empty="No appearances." />
            <FactList label="Credited in sources" items={data.creditedIn} empty="Not a source creator." />
          </FactsSection>
        </>
      )}
    </RecordEditor>
  );
}
