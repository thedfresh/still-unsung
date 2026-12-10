"use client";

import { RecordEditor, type RecordEditorProps } from "@/components/admin/record-editor/record-editor";
import { RecordPicker } from "@/components/admin/record-picker";
import { PersonField } from "@/components/admin/record-editor/person-field";
import { OtherNamesSection } from "@/components/admin/record-editor/text-list-section";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { AddRow, CARD, choiceOptions, DateFields, ListButton, patchRow, RemoveRow, SelectField, Section, SlugField, TextField, type Update } from "@/components/admin/record-editor/controls";
import type { ContentRow, CreatorRow, SourceDraft, SourceEditData, SourceFields } from "@/lib/sources/edit-types";
import { moveContent } from "@/lib/sources/content-order";
import { buildSourceEdits } from "@/lib/sources/source-edits";
import { SOURCE_TEXT_MAX } from "@/lib/validation/source-text";

interface Props {
  draft: SourceDraft;
  update: Update<SourceDraft>;
  data: SourceEditData;
}

function Basics({ draft, update, data }: Props) {
  const set = (patch: Partial<SourceFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  const { fields } = draft;
  return (
    <Section id="fields" title="The source">
      <div className={CARD}>
        <TextField label="Key" value={fields.key} onChange={(key) => set({ key })} hint="A short key such as gallagher-list. Search finds a source by it." />
        <SlugField value={fields.slug ?? ""} onChange={(slug) => set({ slug })} />
        <SelectField label="Kind" value={fields.sourceKindId} onChange={(sourceKindId) => set({ sourceKindId })} options={[["", "No kind"], ...choiceOptions(data.kindChoices)]} />
        {data.linked ? (
          <p>
            This source is linked to Zotero (key {data.zoteroKey}). Zotero gives its title, date and creators, so they are read-only here. Title: {fields.title}
          </p>
        ) : (
          <>
            <TextField label="Title" value={fields.title} onChange={(title) => set({ title })} />
            <DateFields date={draft.date} onChange={(date) => update((d) => ({ ...d, date }))} tag=" of the source" />
          </>
        )}
      </div>
    </Section>
  );
}

const RIGHTS: Array<[keyof SourceFields, string]> = [
  ["licenseCode", "License code"],
  ["licenseUrl", "License URL"],
  ["rightsHolder", "Rights holder"],
  ["creditLine", "Credit line"],
  ["sourceUrl", "Source URL"],
];

function Rights({ draft, update }: Props) {
  return (
    <Section id="rights" title="Rights">
      <div className={CARD}>
        <p>An unknown license keeps the content private. Leave a field empty for not set.</p>
        {RIGHTS.map(([name, label]) => (
          <TextField key={name} label={label} value={String(draft.fields[name])} onChange={(value) => update((d) => ({ ...d, fields: { ...d.fields, [name]: value } }))} />
        ))}
      </div>
    </Section>
  );
}

function CreatorCard({ row, index, update }: { row: CreatorRow; index: number; update: Update<SourceDraft> }) {
  const set = (patch: Partial<CreatorRow>) => update((d) => ({ ...d, creators: patchRow(d.creators, row.key, patch) }));
  return (
    <li className={CARD}>
      <TextField label={`Name of creator ${index + 1}`} value={row.name} onChange={(name) => set({ name })} />
      <TextField label={`Type of creator ${index + 1}`} value={row.creatorType} onChange={(creatorType) => set({ creatorType })} hint="For example author, editor or contributor." />
      <PersonField label={`Person of creator ${index + 1}`} emptyText="Not linked to a person" personId={row.personId} personLabel={row.personLabel} onChange={set} />
      <RemoveRow list="creators" rowKey={row.key} label={`Remove creator ${index + 1}`} update={update} />
    </li>
  );
}

/** The creators. A linked source has Zotero's creators, read-only. A change to a creator moves it to the end of the list. */
function Creators({ draft, update, data }: Props) {
  const shown = draft.creators.filter((c) => !c.removed);
  if (data.linked) {
    return <FactList label="Creators (from Zotero)" items={shown.map((c) => `${c.name} (${c.creatorType})${c.personLabel ? `, linked to ${c.personLabel}` : ""}`)} empty="No creators." />;
  }
  const next = Math.max(0, ...draft.creators.map((c) => c.position)) + 1;
  return (
    <Section id="creators" title="Creators">
      <p>The save cannot change a creator in place. A changed creator goes to the end of the list.</p>
      <ul className="flex flex-col gap-3">
        {shown.map((row, index) => (
          <CreatorCard key={row.key} row={row} index={index} update={update} />
        ))}
      </ul>
      <AddRow list="creators" label="Add a creator" update={update} row={{ name: "", creatorType: "author", personId: null, personLabel: "", position: next }} />
    </Section>
  );
}

function ContentCard({ row, index, update }: { row: ContentRow; index: number; update: Update<SourceDraft> }) {
  const set = (patch: Partial<ContentRow>) => update((d) => ({ ...d, contents: patchRow(d.contents, row.key, patch) }));
  return (
    <li className={CARD}>
      <RecordPicker
        kind="work"
        label={`Work of content ${index + 1}`}
        emptyText="No work yet"
        clearable={false}
        value={row.workId === null ? null : { id: row.workId, label: row.workLabel }}
        onChange={(choice) => set({ workId: choice?.id ?? null, workLabel: choice?.label ?? "" })}
      />
      <TextField label={`Version ID of content ${index + 1}`} value={row.versionId} inputMode="numeric" onChange={(versionId) => set({ versionId })} hint="Optional. A version of the work, by its ID." />
      <TextField label={`Where in the source, content ${index + 1}`} value={row.place} onChange={(place) => set({ place })} hint="A track, a page or a date." />
      <TextField label={`Order of content ${index + 1}`} value={row.position} inputMode="numeric" onChange={(position) => set({ position })} />
      <div className="flex flex-wrap gap-3">
        <ListButton label={`Move content ${index + 1} up`} onClick={() => update((d) => ({ ...d, contents: moveContent(d.contents, row.key, "up") }))} />
        <ListButton label={`Move content ${index + 1} down`} onClick={() => update((d) => ({ ...d, contents: moveContent(d.contents, row.key, "down") }))} />
        <RemoveRow list="contents" rowKey={row.key} label={`Remove content ${index + 1}`} update={update} />
      </div>
    </li>
  );
}

function Contents({ draft, update }: Props) {
  const shown = draft.contents.filter((c) => !c.removed);
  return (
    <Section id="contents" title="Contents">
      <p>The works the source carries, in order.</p>
      {shown.length === 0 ? <p>No contents.</p> : null}
      <ul className="flex flex-col gap-3">
        {shown.map((row, index) => (
          <ContentCard key={row.key} row={row} index={index} update={update} />
        ))}
      </ul>
      <AddRow list="contents" label="Add a content" update={update} row={{ workId: null, workLabel: "", versionId: "", place: "", position: "" }} />
    </Section>
  );
}

/** The extracted text (OCR or a transcript). The archive owns it, so every source's text is editable, a linked one too (item 150). Admin only: no public page shows it. */
function PrivateText({ draft, update }: Props) {
  const { extractedText } = draft.fields;
  return (
    <Section id="text" title="Text (private)">
      <div className={CARD}>
        <p>The stored text of the source (OCR or a transcript). Only admins see it. The Zotero sync never changes it.</p>
        <TextField
          label="Stored text"
          value={extractedText}
          rows={12}
          onChange={(value) => update((d) => ({ ...d, fields: { ...d.fields, extractedText: value } }))}
          hint={`${extractedText.length} of ${SOURCE_TEXT_MAX} characters. Leave it empty for no text.`}
        />
      </div>
    </Section>
  );
}

/** The source editor. */
export function SourceEditor(props: RecordEditorProps<SourceEditData>) {
  const { data } = props;
  return (
    <RecordEditor kind="source" {...props} build={(rev, base, work) => buildSourceEdits(data.id, rev, data.linked, base, work)}>
      {(sections) => (
        <>
          <Basics {...sections} />
          <OtherNamesSection {...sections} />
          <Creators {...sections} />
          <Contents {...sections} />
          <Rights {...sections} />
          <PrivateText {...sections} />
          <PanelSections {...sections} />
          <FactsSection data={data} record="source">
            <FactList label="Cited by" items={data.citedBy} empty="No record cites this source." />
          </FactsSection>
        </>
      )}
    </RecordEditor>
  );
}
