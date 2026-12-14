"use client";

import { fieldPaths, Section, SlugField, TextField, useFieldBox, type Update } from "@/components/admin/record-editor/controls";
import { RecordEditor, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import { appearedAtWords, privatePillWords } from "@/lib/data/wording";
import { namesPart, summaryWords } from "@/lib/data/wording/record-groups";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { InstrumentChecks } from "@/components/admin/record-editor/instrument-checks";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { WholeRecordCite } from "@/components/admin/record-editor/record-cite";
import { OtherNamesSection } from "@/components/admin/record-editor/text-list-section";
import type { PersonDraft, PersonEditData, PersonFields } from "@/lib/people/edit-types";
import { buildPersonEdits } from "@/lib/people/person-edits";
import { TextLink } from "@/components/admin/ui/components";
import { adminHref } from "@/lib/record-links";

interface Props {
  draft: PersonDraft;
  update: Update<PersonDraft>;
  data: PersonEditData;
}

function Basics({ draft, update, data }: Props) {
  const set = (patch: Partial<PersonFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  const { fields } = draft;
  const fieldBox = useFieldBox();
  return (
    <>
      <Section
        id="fields"
        title="The person"
        summary={summaryWords([fields.name, fields.key ? `key ${fields.key}` : null])}
        changes={["citations", ...fieldPaths("name", "slug", "firstName", "lastName", "key", "email")]}
      >
        <div className={fieldBox}>
          <WholeRecordCite noun="person" draft={draft} update={update} />
          <TextField label="Name" value={fields.name} onChange={(name) => set({ name })} />
          <SlugField value={fields.slug ?? ""} onChange={(slug) => set({ slug })} />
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
  const fieldBox = useFieldBox();
  const names = draft.instruments.map((pick) => data.instrumentChoices.find((choice) => choice.id === pick.instrumentId)?.label ?? "");
  return (
    <Section id="instruments" title="Default instruments" summary={summaryWords([namesPart("Instruments", names, 3)])} changes={["instruments"]}>
      <div className={fieldBox}>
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

/** The bands the person is a member of, each with an "Edit" link to the band's editor (the members are edited there). */
function BandLinks({ bands }: { bands: PersonEditData["bands"] }) {
  return (
    <div>
      <h3 className="text-lg font-semibold">Bands (edit the members on the band)</h3>
      {bands.length === 0 ? (
        <p>Not a member of a band.</p>
      ) : (
        <ul className="list-disc pl-6">
          {bands.map((band) => (
            <li key={band.bandId} className="break-words">
              {band.line} <TextLink href={adminHref("Band", band.bandId) ?? "/admin/lists"}>Edit<span className="sr-only"> the band: {band.line}</span></TextLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The person editor, in the record frame (HSA-437). */
export function PersonEditor(props: EditorPageProps<PersonEditData>) {
  const { data } = props;
  return (
    <RecordEditor
      kind="person"
      {...props}
      build={(rev, base, work) => buildPersonEdits(data.id, rev, base, work)}
      head={{
        kind: "Person",
        name: data.name,
        pills: [...privatePillWords(data.draft.fields.publicMark), appearedAtWords(data.shows)],
        type: "Person",
        noun: "person",
        listPath: "/admin/people",
        navNoun: "person",
      }}
    >
      {(sections) => (
        <>
          <Basics {...sections} />
          <Instruments {...sections} />
          <PanelSections {...sections} />
          <FactsSection data={data} record="person" summary={[appearedAtWords(data.shows), namesPart("Bands", data.bands.map((band) => band.line))]}>
            <BandLinks bands={data.bands} />
            <FactList label="Where the person appears" items={data.appearances} empty="No appearances." />
            <FactList label="Credited in sources" items={data.creditedIn} empty="Not a source creator." />
          </FactsSection>
        </>
      )}
    </RecordEditor>
  );
}
