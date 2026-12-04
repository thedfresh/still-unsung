"use client";

import { useState } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { PersonField } from "@/components/admin/record-editor/person-field";
import { TextListSection } from "@/components/admin/record-editor/text-list-section";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { EditorForm } from "@/components/admin/record-editor/editor-form";
import { AddRow, CARD, choiceOptions, DateFields, patchRow, RemoveRow, SelectField, Section, TextField, type Update } from "@/components/admin/record-editor/controls";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ContentRow, CreatorRow, SourceDraft, SourceEditData, SourceFields } from "@/lib/sources/edit-types";
import { buildSourceEdits } from "@/lib/sources/source-edits";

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
      <RemoveRow list="contents" rowKey={row.key} label={`Remove content ${index + 1}`} update={update} />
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

function Form({ data, recent }: { data: SourceEditData; recent: RecentEvidence[] }) {
  const [draft, setDraft] = useState<SourceDraft>(data.draft);
  const props = { draft, update: setDraft, data };
  return (
    <EditorForm build={() => buildSourceEdits(data.id, data.rev, data.linked, data.draft, draft)} recent={recent}>
      <Basics {...props} />
      <TextListSection id="names" title="Other names" noun="other name" items={draft.otherNames} onChange={(otherNames) => setDraft((d) => ({ ...d, otherNames }))} />
      <Creators {...props} />
      <Contents {...props} />
      <Rights {...props} />
      <PanelSections {...props} />
      <FactsSection data={data} record="source">
        <FactList label="Cited by" items={data.citedBy} empty="No record cites this source." />
      </FactsSection>
    </EditorForm>
  );
}

/** The source editor. It starts over from the stored source after each save, so the form holds the new `rev` values. */
export function SourceEditor({ data, recent }: { data: SourceEditData; recent: RecentEvidence[] }) {
  return <Form key={JSON.stringify(data.draft) + data.rev} data={data} recent={recent} />;
}
