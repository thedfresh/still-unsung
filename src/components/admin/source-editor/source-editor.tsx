"use client";

import { RecordEditor, type RecordEditorProps } from "@/components/admin/record-editor/record-editor";
import { RecordPicker } from "@/components/admin/record-picker";
import { WorkVersionField } from "@/components/admin/record-editor/work-version-field";
import { PersonField } from "@/components/admin/record-editor/person-field";
import { WholeRecordCite } from "@/components/admin/record-editor/record-cite";
import { OtherNamesSection } from "@/components/admin/record-editor/text-list-section";
import { PANEL_JUMP, PanelSections } from "@/components/admin/record-editor/panel-sections";
import type { JumpSection } from "@/components/admin/record-editor/record-frame";
import type { ReactNode } from "react";
import { TextEditor } from "@/components/admin/ui/text-editor";
import { privatePillWords } from "@/lib/data/wording";
import type { Choice } from "@/lib/records/edit-types";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { ROW_LINE } from "@/components/admin/record-editor/row-more";
import { AddRow, BUTTON, CARD, choiceOptions, DateFields, patchRow, RemoveRow, SelectField, Section, SlugField, TextField, useFieldBox, type Update } from "@/components/admin/record-editor/controls";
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
    <Section id="rights" title="Rights">
      <div className={useFieldBox()}>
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
    <li className={`${CARD} ${ROW_LINE}`}>
      <div className="min-w-40 flex-1">
        <TextField label={`Name of creator ${index + 1}`} value={row.name} onChange={(name) => set({ name })} />
      </div>
      <div className="w-40 min-w-0">
        <TextField label={`Type of creator ${index + 1}`} value={row.creatorType} onChange={(creatorType) => set({ creatorType })} />
      </div>
      <div className="min-w-48 flex-1">
        <PersonField label={`Person of creator ${index + 1}`} emptyText="Not linked to a person" personId={row.personId} personLabel={row.personLabel} onChange={set} />
      </div>
      <div className="ml-auto pb-0.5">
        <RemoveRow list="creators" rowKey={row.key} label={`Remove creator ${index + 1}`} update={update} />
      </div>
    </li>
  );
}

/** The creators. A linked source has Zotero's creators, read-only. A change to a creator moves it to the end of the list. */
function Creators({ draft, update, data }: Props) {
  const shown = draft.creators.filter((c) => !c.removed);
  if (data.linked) {
    // A card of its own, in the jump bar, as the editable creators are.
    return (
      <Section id="creators" title="Creators">
        <FactList label="From Zotero (read-only)" items={shown.map((c) => `${c.name} (${c.creatorType})${c.personLabel ? `, linked to ${c.personLabel}` : ""}`)} empty="No creators." />
      </Section>
    );
  }
  const next = Math.max(0, ...draft.creators.map((c) => c.position)) + 1;
  return (
    <Section id="creators" title="Creators">
      <p>The save cannot change a creator in place. A changed creator goes to the end of the list. The type is for example author, editor or contributor.</p>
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
  const move = (way: "up" | "down") => update((d) => ({ ...d, contents: moveContent(d.contents, row.key, way) }));
  return (
    <li className={`${CARD} ${ROW_LINE}`}>
      <div className="min-w-48 flex-1">
        <RecordPicker
          kind="work"
          label={`Work of content ${index + 1}`}
          emptyText="No work yet"
          clearable={false}
          value={row.workId === null ? null : { id: row.workId, label: row.workLabel }}
          onChange={(choice) => set({ workId: choice?.id ?? null, workLabel: choice?.label ?? "", ...(choice?.id === row.workId ? {} : { versionId: "", versionLabel: "" }) })}
        />
      </div>
      <div className="w-56 min-w-0">
        <WorkVersionField label={`Version of content ${index + 1}`} workId={row.workId} value={row.versionId} savedLabel={row.versionLabel} onChange={(versionId) => set({ versionId })} />
      </div>
      <div className="w-44 min-w-0">
        <TextField label={`Where in the source, content ${index + 1}`} value={row.place} onChange={(place) => set({ place })} />
      </div>
      <div className="w-24 min-w-0">
        <TextField label={`Order of content ${index + 1}`} value={row.position} inputMode="numeric" onChange={(position) => set({ position })} />
      </div>
      <div className="ml-auto flex items-center gap-2 pb-0.5">
        <button type="button" className={BUTTON} aria-label={`Move content ${index + 1} up`} onClick={() => move("up")}>
          ↑
        </button>
        <button type="button" className={BUTTON} aria-label={`Move content ${index + 1} down`} onClick={() => move("down")}>
          ↓
        </button>
        <RemoveRow list="contents" rowKey={row.key} label={`Remove content ${index + 1}`} update={update} />
      </div>
      <p className="w-full text-small text-muted">The version is optional: pick one of the versions of the work. Where is a track, a page or a date.</p>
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
      <AddRow list="contents" label="Add a content" update={update} row={{ workId: null, workLabel: "", versionId: "", versionLabel: "", place: "", position: "" }} />
    </Section>
  );
}

/** The extracted text (OCR or a transcript). The archive owns it, so every source's text is editable, a linked one too (item 150). Admin only: no public page shows it. */
function PrivateText({ draft, update }: Props) {
  const { extractedText } = draft.fields;
  return (
    <Section id="text" title="Text (private)">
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

/** The jump bar of the source editor, in the order of its cards. */
const sourceSections = (): JumpSection[] => [
  { id: "fields", label: "The source" },
  { id: "names", label: "Other names" },
  { id: "creators", label: "Creators" },
  { id: "contents", label: "Contents" },
  { id: "rights", label: "Rights" },
  { id: "text", label: "Text (private)" },
  ...PANEL_JUMP,
];

const linkOf = (source: Choice | null) => (source ? { href: `/admin/sources/${source.id}`, label: source.label } : null);

/** The source editor, in the record frame (HSA-449). */
export function SourceEditor({ merged, ...props }: RecordEditorProps<SourceEditData> & { merged?: ReactNode }) {
  const { data } = props;
  return (
    <RecordEditor
      kind="source"
      {...props}
      build={(rev, base, work) => buildSourceEdits(data.id, rev, data.linked, base, work)}
      head={{
        kind: data.linked ? "Source · Zotero" : "Source",
        name: data.name,
        pills: [...privatePillWords(data.draft.fields.publicMark), ...(data.linked ? ["Zotero"] : [])],
        type: "Source",
        noun: "source",
        listPath: "/admin/sources",
        id: data.id,
        navLabel: "Sources in the sources list's order",
        navNoun: "source",
        previous: linkOf(data.neighbours.previous),
        next: linkOf(data.neighbours.next),
        publicHref: data.publicHref,
        sections: sourceSections(),
        recent: props.recent,
        merged,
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
          <FactsSection data={data} record="source">
            <FactList label="Cited by" items={data.citedBy} empty="No record cites this source." />
          </FactsSection>
        </>
      )}
    </RecordEditor>
  );
}
