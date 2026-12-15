"use client";

import { Section, SlugField, TextField, useFieldBox, type Update } from "@/components/admin/record-editor/controls";
import { RecordEditor, useSavedDraft, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import { countNote } from "@/lib/data/wording/record-groups";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { InstrumentChecks } from "@/components/admin/record-editor/instrument-checks";
import { SourcesCard } from "@/components/admin/record-editor/panel-links";
import { NotesCard, PageTextCard } from "@/components/admin/record-editor/panel-text";
import { roleHead } from "@/components/admin/record-editor/role-list";
import { TextList } from "@/components/admin/record-editor/text-list-section";
import { CardRow } from "@/components/admin/ui/record-shell";
import type { PersonDraft, PersonEditData, PersonFields } from "@/lib/people/edit-types";
import { buildPersonEdits } from "@/lib/people/person-edits";
import { TextLink } from "@/components/admin/ui/components";
import { adminHref } from "@/lib/record-links";

interface Props {
  draft: PersonDraft;
  update: Update<PersonDraft>;
  data: PersonEditData;
}

const fieldsOf = (update: Update<PersonDraft>) => (patch: Partial<PersonFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));

/** The person's names: the name, its parts, and the other names that search finds. */
function Names({ draft, update }: Props) {
  const set = fieldsOf(update);
  const saved = useSavedDraft<PersonDraft>();
  const { fields } = draft;
  return (
    <Section id="names" title="Names" half note={countNote(draft.otherNames.length, "other name")}>
      <div className={useFieldBox()}>
        <TextField label="Name" value={fields.name} onChange={(name) => set({ name })} />
        <TextField label="First name" value={fields.firstName} onChange={(firstName) => set({ firstName })} />
        <TextField label="Last name" value={fields.lastName} onChange={(lastName) => set({ lastName })} />
        {draft.otherNames.length === 0 ? <p className="text-small text-muted">No other names</p> : null}
        <TextList id="other-names" title="Other names" noun="other name" items={draft.otherNames} saved={saved?.otherNames} onChange={(otherNames) => update((d) => ({ ...d, otherNames }))} />
      </div>
    </Section>
  );
}

/** How the archive finds the person: the key, the address, and the private email. */
function Finding({ draft, update, data }: Props) {
  const set = fieldsOf(update);
  const { fields } = draft;
  return (
    <Section id="fields" title="Key and address" half>
      <div className={useFieldBox()}>
        <TextField
          label="Key"
          value={fields.key}
          onChange={(key) => set({ key })}
          hint={data.isHunter ? "This is Robert Hunter's key. It cannot change: the counting rules and the import find him by it." : "A short key such as bill-gallagher. Search finds a person by it."}
        />
        <SlugField value={fields.slug ?? ""} onChange={(slug) => set({ slug })} />
        <TextField label="Email (private)" value={fields.email} onChange={(email) => set({ email })} hint="Only admins see it." />
      </div>
    </Section>
  );
}

function Instruments({ draft, update, data }: Props) {
  const fieldBox = useFieldBox();
  return (
    <Section id="instruments" title="Default instruments" kind="played" half note={countNote(draft.instruments.length, "instrument")}>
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

/**
 * The person editor, in the record shell (HSA-527). The list card names the main role and lists
 * where the person appears, grouped by role (HSA-536). The panel opens with the page text, the
 * largest card, and the Names, Notes and Sources cards under it.
 */
export function PersonEditor(props: EditorPageProps<PersonEditData>) {
  const { data } = props;
  return (
    <RecordEditor
      kind="person"
      {...props}
      build={(rev, base, work) => buildPersonEdits(data.id, rev, base, work)}
      head={{
        ...roleHead(data),
        tone: "facts",
        aboutNote: "page text, names, sources",
        type: "Person",
        noun: "person",
        listPath: "/admin/people",
        navNoun: "person",
      }}
    >
      {(sections) => (
        <>
          <PageTextCard {...sections} noun="person" />
          <CardRow>
            <Names {...sections} />
            <NotesCard {...sections} />
            <SourcesCard {...sections} noun="person" />
          </CardRow>
          <Finding {...sections} />
          <Instruments {...sections} />
          <FactsSection data={data} record="person">
            <BandLinks bands={data.bands} />
            <FactList label="Links by kind" items={data.appearances} empty="No links." />
            <FactList label="Credited in sources" items={data.creditedIn} empty="Not a source creator." />
          </FactsSection>
        </>
      )}
    </RecordEditor>
  );
}
