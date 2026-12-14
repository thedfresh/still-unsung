"use client";

import { RecordEditor, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import { RecordPicker } from "@/components/admin/record-picker";
import { WorkVersionField } from "@/components/admin/record-editor/work-version-field";
import { PersonField } from "@/components/admin/record-editor/person-field";
import { WholeRecordCite } from "@/components/admin/record-editor/record-cite";
import { OtherNamesSection } from "@/components/admin/record-editor/text-list-section";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { countPart, namesPart, summaryWords, wordCount } from "@/lib/data/wording/record-groups";
import { TextEditor } from "@/components/admin/ui/text-editor";
import { privatePillWords } from "@/lib/data/wording";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { AddRow, choiceOptions, DateFields, dropRow, fieldPaths, fresh, ListButton, patchRow, SelectField, Section, SlugField, TextField, useFieldBox, type Update } from "@/components/admin/record-editor/controls";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { moveKept } from "@/lib/order/move-item";
import type { ContentRow, CreatorRow, SourceDraft, SourceEditData, SourceFields } from "@/lib/sources/edit-types";
import { addContent, moveContent } from "@/lib/sources/content-order";
import { buildSourceEdits } from "@/lib/sources/source-edits";
import { isNewRecord, newNamed, newOf } from "@/lib/records/new-records";
import { SOURCE_TEXT_MAX } from "@/lib/validation/source-text";

interface Props {
  draft: SourceDraft;
  update: Update<SourceDraft>;
  data: SourceEditData;
}

function Basics({ draft, update, data }: Props) {
  const set = (patch: Partial<SourceFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  const { fields } = draft;
  const kind = data.kindChoices.find((choice) => String(choice.id) === fields.sourceKindId)?.label;
  return (
    <Section
      id="fields"
      title="The source"
      summary={summaryWords([fields.title, kind, draft.date.asWritten || draft.date.year])}
      changes={["citations", "date", ...fieldPaths("key", "slug", "sourceKindId", "title")]}
    >
      <div className={useFieldBox()}>
        <WholeRecordCite noun="source" draft={draft} update={update} />
        <TextField label="Key" value={fields.key} onChange={(key) => set({ key })} hint="A short key such as gallagher-list. Search finds a source by it." />
        <SlugField value={fields.slug ?? ""} onChange={(slug) => set({ slug })} />
        <SelectField label="Kind" value={fields.sourceKindId} onChange={(sourceKindId) => set({ sourceKindId })} options={[["", "No kind"], ...choiceOptions(data.kindChoices)]} />
        {data.linked ? (
          <p>
            <span className="mr-2 inline-flex items-center rounded-pill border border-line bg-surface px-3 py-0.5 text-small font-medium">Zotero</span>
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
    <Section
      id="rights"
      title="Rights"
      summary={draft.fields.licenseCode ? `License: ${draft.fields.licenseCode}` : "License not known: the content stays private"}
      changes={fieldPaths(...RIGHTS.map(([name]) => name))}
    >
      <div className={useFieldBox()}>
        <p>An unknown license keeps the content private. Leave a field empty for not set.</p>
        {RIGHTS.map(([name, label]) => (
          <TextField key={name} label={label} value={String(draft.fields[name])} onChange={(value) => update((d) => ({ ...d, fields: { ...d.fields, [name]: value } }))} />
        ))}
      </div>
    </Section>
  );
}

/** Move a creator among the creators that stay: the save stores them in this order. */
const moveCreator = (d: SourceDraft, from: number, to: number): SourceDraft => ({ ...d, creators: moveKept(d.creators, from, to) });

function CreatorCard({ row, index, count, update }: { row: CreatorRow; index: number; count: number; update: Update<SourceDraft> }) {
  const set = (patch: Partial<CreatorRow>) => update((d) => ({ ...d, creators: patchRow(d.creators, row.key, patch) }));
  return (
    <ListRow
      rowKey={row.key}
      name={`creator ${index + 1}`}
      index={index}
      count={count}
      onMove={(to) => update((d) => moveCreator(d, index, to))}
      onDelete={() => update((d) => ({ ...d, creators: dropRow(d.creators, row.key) }))}
    >
      <div className="min-w-40 flex-1">
        <TextField label={`Name of creator ${index + 1}`} value={row.name} onChange={(name) => set({ name })} />
      </div>
      <div className="w-40 min-w-0">
        <TextField label={`Type of creator ${index + 1}`} value={row.creatorType} onChange={(creatorType) => set({ creatorType })} />
      </div>
      <div className="min-w-48 flex-1">
        <PersonField label={`Person of creator ${index + 1}`} emptyText="Not linked to a person" personId={row.personId} personLabel={row.personLabel} onChange={set} />
      </div>
    </ListRow>
  );
}

/** The creators, in order. A linked source has Zotero's creators, read-only. */
function Creators({ draft, update, data }: Props) {
  const shown = draft.creators.filter((c) => !c.removed);
  const summary = summaryWords([namesPart("Creators", shown.map((c) => c.name))]);
  if (data.linked) {
    // A group of its own, as the editable creators are.
    return (
      <Section id="creators" title="Creators" summary={summary}>
        <FactList label="From Zotero (read-only)" items={shown.map((c) => `${c.name} (${c.creatorType})${c.personLabel ? `, linked to ${c.personLabel}` : ""}`)} empty="No creators." />
      </Section>
    );
  }
  const next = Math.max(0, ...draft.creators.map((c) => c.position)) + 1;
  return (
    <Section id="creators" title="Creators" summary={summary} changes={["creators"]}>
      <p>The creators are in order. Drag a creator, or use its ⋯ menu, to move it. The type is for example author, editor or contributor.</p>
      <RowList label="Creators" onReorder={(from, to) => update((d) => moveCreator(d, from, to))}>
        {shown.map((row, index) => (
          <CreatorCard key={row.key} row={row} index={index} count={shown.length} update={update} />
        ))}
      </RowList>
      <AddRow list="creators" label="Add a creator" update={update} row={{ name: "", creatorType: "author", personId: null, personLabel: "", position: next }} />
    </Section>
  );
}

/**
 * Make a new work for one content (HSA-515): one typed title is one new work across the contents
 * (`newNamed`). The save makes it with the usual work kind; a new work has no version yet.
 */
function pickNewWork(d: SourceDraft, key: string, title: string): SourceDraft {
  const named = newOf(d.contents.filter((c) => !c.removed).map((c) => ({ id: c.workId, label: c.workLabel })));
  const work = newNamed(title, named);
  return { ...d, contents: patchRow(d.contents, key, { workId: work.id, workLabel: work.label, versionId: "", versionLabel: "" }) };
}

function ContentCard({ row, index, count, update, canMakeWork }: { row: ContentRow; index: number; count: number; update: Update<SourceDraft>; canMakeWork: boolean }) {
  const set = (patch: Partial<ContentRow>) => update((d) => ({ ...d, contents: patchRow(d.contents, row.key, patch) }));
  return (
    <ListRow
      rowKey={row.key}
      name={`content ${index + 1}`}
      index={index}
      count={count}
      onMove={(to) => update((d) => ({ ...d, contents: moveContent(d.contents, index, to) }))}
      onDelete={() => update((d) => ({ ...d, contents: dropRow(d.contents, row.key) }))}
    >
      <div className="min-w-48 flex-1">
        {/* No "+ New work" when the work kind list is empty: a new work needs a kind. */}
        <RecordPicker
          kind="work"
          label={`Work of content ${index + 1}`}
          emptyText="No work yet"
          clearable={false}
          value={row.workId === null ? null : { id: row.workId, label: row.workLabel }}
          onChange={(choice) => set({ workId: choice?.id ?? null, workLabel: choice?.label ?? "", ...(choice?.id === row.workId ? {} : { versionId: "", versionLabel: "" }) })}
          onNew={canMakeWork ? (title) => update((d) => pickNewWork(d, row.key, title)) : undefined}
        />
      </div>
      <div className="w-56 min-w-0">
        {/* A new work has no versions to read until its save. */}
        <WorkVersionField label={`Version of content ${index + 1}`} workId={isNewRecord(row.workId) ? null : row.workId} value={row.versionId} savedLabel={row.versionLabel} onChange={(versionId) => set({ versionId })} />
      </div>
      <div className="w-44 min-w-0">
        <TextField label={`Where in the source, content ${index + 1}`} value={row.place} onChange={(place) => set({ place })} />
      </div>
    </ListRow>
  );
}

/** The works the source carries, in order. The order changes by drag, Alt+↑/↓ or the ⋯ menu: no field holds it. */
function Contents({ draft, update, data }: Props) {
  const shown = draft.contents.filter((c) => !c.removed);
  return (
    <Section id="contents" title="Contents" summary={summaryWords([namesPart("Works", shown.map((c) => c.workLabel), 3)])} changes={["contents"]}>
      <p>The works the source carries, in order. Drag a content, or use its ⋯ menu, to move it. The version is optional: pick one of the versions of the work. Where is a track, a page or a date.</p>
      {shown.length === 0 ? <p>No contents.</p> : null}
      <RowList label="Contents" onReorder={(from, to) => update((d) => ({ ...d, contents: moveContent(d.contents, from, to) }))}>
        {shown.map((row, index) => (
          <ContentCard key={row.key} row={row} index={index} count={shown.length} update={update} canMakeWork={data.newWorkKindId !== null} />
        ))}
      </RowList>
      <ListButton
        label="Add a content"
        onClick={() => update((d) => ({ ...d, contents: addContent(d.contents, { ...fresh("contents"), workId: null, workLabel: "", versionId: "", versionLabel: "", place: "", position: "" }) }))}
      />
    </Section>
  );
}

/** The extracted text (OCR or a transcript). The archive owns it, so every source's text is editable, a linked one too (item 150). Admin only: no public page shows it. */
function PrivateText({ draft, update }: Props) {
  const { extractedText } = draft.fields;
  return (
    <Section id="text" title="Text (private)" summary={extractedText ? `Stored text: ${wordCount(extractedText)} words` : "No stored text"} changes={fieldPaths("extractedText")}>
      <div className={useFieldBox()}>
        <p>The stored text of the source (OCR or a transcript). Only admins see it. The Zotero sync never changes it.</p>
        <TextEditor
          label="Stored text"
          links={false}
          value={extractedText}
          rows={12}
          onChange={(value) => update((d) => ({ ...d, fields: { ...d.fields, extractedText: value } }))}
          hint={`${extractedText.length} of ${SOURCE_TEXT_MAX} characters. Leave it empty for no text.`}
        />
      </div>
    </Section>
  );
}

/** The source editor, in the record frame (HSA-449). */
export function SourceEditor(props: EditorPageProps<SourceEditData>) {
  const { data } = props;
  return (
    <RecordEditor
      kind="source"
      {...props}
      build={(rev, base, work) => buildSourceEdits(data.id, rev, data.linked, base, work, data.newWorkKindId)}
      head={{
        kind: data.linked ? "Source · Zotero" : "Source",
        name: data.name,
        pills: [...privatePillWords(data.draft.fields.publicMark), ...(data.linked ? ["Zotero"] : [])],
        type: "Source",
        noun: "source",
        listPath: "/admin/sources",
        navNoun: "source",
      }}
    >
      {(sections) => (
        <>
          <Basics {...sections} />
          <OtherNamesSection {...sections} />
          <Creators {...sections} />
          <Contents {...sections} />
          <Rights {...sections} />
          <PrivateText {...sections} />
          <PanelSections {...sections} />
          <FactsSection data={data} record="source" summary={[countPart("Cited by", data.citedBy.length)]}>
            <FactList label="Cited by" items={data.citedBy} empty="No record cites this source." />
          </FactsSection>
        </>
      )}
    </RecordEditor>
  );
}
