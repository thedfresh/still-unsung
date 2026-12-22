"use client";

import { RecordEditor, useRowChanges, useSavedDraft, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import { RecordPicker } from "@/components/admin/record-picker";
import { WorkVersionField } from "@/components/admin/record-editor/work-version-field";
import { PersonField } from "@/components/admin/record-editor/person-field";
import { OtherNamesSection } from "@/components/admin/record-editor/text-list-section";
import { SourcesCard } from "@/components/admin/record-editor/panel-links";
import { NotesCard, PageTextCard } from "@/components/admin/record-editor/panel-text";
import { cardHead } from "@/components/admin/record-editor/role-list";
import { countNote, wordCount } from "@/lib/data/wording/record-groups";
import { TextEditor } from "@/components/admin/ui/text-editor";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { AddRow, choiceOptions, DateFields, dropRow, fresh, ListButton, patchRow, SelectField, Section, SlugField, TextField, useFieldBox, type Update } from "@/components/admin/record-editor/controls";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { moveKept } from "@/lib/order/move-item";
import type { ContentRow, CreatorRow, SourceDraft, SourceEditData, SourceFields } from "@/lib/sources/edit-types";
import { addContent, moveContent } from "@/lib/sources/content-order";
import { buildSourceEdits, contentNames, creatorNames, withShownSlug } from "@/lib/sources/source-edits";
import { isNewRecord, newNamed, newOf } from "@/lib/records/new-records";
import { isAlbumKind } from "@/lib/data/sources/album";
import { SOURCE_TEXT_MAX } from "@/lib/validation/source-text";

interface Props {
  draft: SourceDraft;
  update: Update<SourceDraft>;
  data: SourceEditData;
}

/** True when the form's kind is album. */
const isAlbum = (data: SourceEditData, fields: SourceFields) => isAlbumKind(data.kindChoices.find((kind) => String(kind.id) === fields.sourceKindId)?.label);

function Basics({ draft, update, data }: Props) {
  const set = (patch: Partial<SourceFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  const { fields } = draft;
  // Only an album has a page, so only an album has an address (item 208).
  const album = isAlbum(data, fields);
  return (
    <Section id="fields" title="The source" half>
      <div className={useFieldBox()}>
        <SelectField label="Kind" value={fields.sourceKindId} onChange={(sourceKindId) => set({ sourceKindId })} options={[["", "No kind"], ...choiceOptions(data.kindChoices)]} />
        <TextField label="Key" value={fields.key} onChange={(key) => set({ key })} hint="A short key such as gallagher-list. Search finds a source by it." />
        {album ? <SlugField value={fields.slug ?? ""} onChange={(slug) => set({ slug })} /> : null}
        <TextField label="Title" value={fields.title} onChange={(title) => set({ title })} />
        {data.linked ? (
          <p>
            <span className="mr-2 inline-flex items-center rounded-pill border border-line bg-surface px-3 py-0.5 text-small font-medium">Zotero</span>
            This source is linked to Zotero (key {data.zoteroKey}). Zotero gives its date and creators, so they are read-only here. The title is the site&apos;s own: a change in Zotero does not change it.
          </p>
        ) : (
          <DateFields date={draft.date} onChange={(date) => update((d) => ({ ...d, date }))} tag=" of the source" />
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
    <Section id="rights" title="Rights" kind="sources" half note={draft.fields.licenseCode ? undefined : "License not known"}>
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

/** Where a row sits and what it is called: its name (`itemNames`), its place in the list, and the list's length. */
interface RowPlace {
  name: string;
  index: number;
  count: number;
}

/** One creator, called by its saved name ("Invented Author"), or "the new creator" before its save. */
function CreatorCard({ row, place, update }: { row: CreatorRow; place: RowPlace; update: Update<SourceDraft> }) {
  const { name, index } = place;
  const set = (patch: Partial<CreatorRow>) => update((d) => ({ ...d, creators: patchRow(d.creators, row.key, patch) }));
  return (
    <ListRow rowKey={row.key} {...place} onMove={(to) => update((d) => moveCreator(d, index, to))} onDelete={() => update((d) => ({ ...d, creators: dropRow(d.creators, row.key) }))}>
      <div className="min-w-40 flex-1">
        <TextField label={`Name of ${name}`} value={row.name} onChange={(text) => set({ name: text })} />
      </div>
      <div className="w-40 min-w-0">
        <TextField label={`Type of ${name}`} value={row.creatorType} onChange={(creatorType) => set({ creatorType })} />
      </div>
      <div className="min-w-48 flex-1">
        <PersonField label={`Person of ${name}`} emptyText="Not linked to a person" personId={row.personId} personLabel={row.personLabel} onChange={set} />
      </div>
    </ListRow>
  );
}

/** The creators, in order. A linked source has Zotero's creators, read-only. */
function Creators({ draft, update, data }: Props) {
  const shown = draft.creators.filter((c) => !c.removed);
  const note = countNote(shown.length, "creator");
  const changes = useRowChanges(draft, (d) => d.creators);
  const names = creatorNames(draft.creators, useSavedDraft<SourceDraft>()?.creators ?? []);
  if (data.linked) {
    // A card of its own, as the editable creators are.
    return (
      <Section id="creators" title="Creators" half note={note}>
        <FactList label="From Zotero (read-only)" items={shown.map((c) => `${c.name} (${c.creatorType})${c.personLabel ? `, linked to ${c.personLabel}` : ""}`)} empty="No creators." />
      </Section>
    );
  }
  const next = Math.max(0, ...draft.creators.map((c) => c.position)) + 1;
  return (
    <Section id="creators" title="Creators" note={note}>
      <p>The creators are in order. Drag a creator by its handle, or use ↑ ↓, to move it. The type is for example author, editor or contributor.</p>
      <RowList label="Creators" changes={changes} onReorder={(from, to) => update((d) => moveCreator(d, from, to))}>
        {shown.map((row, index) => (
          <CreatorCard key={row.key} row={row} place={{ name: names.get(row.key) ?? "the new creator", index, count: shown.length }} update={update} />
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

/** One content, called by its work ("Box of Rain"), or "the new work" before a work is picked. */
function ContentCard({ row, place, update, canMakeWork }: { row: ContentRow; place: RowPlace; update: Update<SourceDraft>; canMakeWork: boolean }) {
  const { name, index } = place;
  const set = (patch: Partial<ContentRow>) => update((d) => ({ ...d, contents: patchRow(d.contents, row.key, patch) }));
  return (
    <ListRow
      rowKey={row.key}
      {...place}
      onMove={(to) => update((d) => ({ ...d, contents: moveContent(d.contents, index, to) }))}
      onDelete={() => update((d) => ({ ...d, contents: dropRow(d.contents, row.key) }))}
    >
      <div className="min-w-48 flex-1">
        {/* No "+ New work" when the work kind list is empty: a new work needs a kind. */}
        <RecordPicker
          kind="work"
          label={`Work of ${name}`}
          emptyText="No work yet"
          clearable={false}
          value={row.workId === null ? null : { id: row.workId, label: row.workLabel }}
          onChange={(choice) => set({ workId: choice?.id ?? null, workLabel: choice?.label ?? "", ...(choice?.id === row.workId ? {} : { versionId: "", versionLabel: "" }) })}
          onNew={canMakeWork ? (title) => update((d) => pickNewWork(d, row.key, title)) : undefined}
        />
      </div>
      <div className="w-56 min-w-0">
        {/* A new work has no versions to read until its save. */}
        <WorkVersionField label={`Version of ${name}`} workId={isNewRecord(row.workId) ? null : row.workId} value={row.versionId} savedLabel={row.versionLabel} onChange={(versionId) => set({ versionId })} />
      </div>
      <div className="w-44 min-w-0">
        <TextField label={`Where in the source, ${name}`} value={row.place} onChange={(place) => set({ place })} />
      </div>
    </ListRow>
  );
}

/** The works the source carries, in order. The order changes by drag, Alt+↑/↓ or the ⋯ menu: no field holds it. */
function Contents({ draft, update, data }: Props) {
  const shown = draft.contents.filter((c) => !c.removed);
  const names = contentNames(draft.contents);
  return (
    <Section id="contents" title="Contents" kind="words" note={countNote(shown.length, "work")}>
      <p>The works the source carries, in order. Drag a content by its handle, or use ↑ ↓, to move it. The version is optional: pick one of the versions of the work. Where is a track, a page or a date.</p>
      {shown.length === 0 ? <p>No contents.</p> : null}
      <RowList label="Contents" changes={useRowChanges(draft, (d) => d.contents)} onReorder={(from, to) => update((d) => ({ ...d, contents: moveContent(d.contents, from, to) }))}>
        {shown.map((row, index) => (
          <ContentCard key={row.key} row={row} place={{ name: names.get(row.key) ?? "the new work", index, count: shown.length }} update={update} canMakeWork={data.newWorkKindId !== null} />
        ))}
      </RowList>
      <ListButton
        label="Add a content"
        onClick={() => update((d) => ({ ...d, contents: addContent(d.contents, { ...fresh("contents"), workId: null, workLabel: "", versionId: "", versionLabel: "", place: "", position: "" }) }))}
      />
    </Section>
  );
}

/**
 * The extracted text (OCR or a transcript), the largest card of the panel (HSA-537). The archive
 * owns it, so every source's text is editable, a linked one too (item 150). Admin only: no public
 * page shows it.
 */
function PrivateText({ draft, update }: Props) {
  const { extractedText } = draft.fields;
  return (
    <Section id="text" title="Text (private)" kind="notes" note={countNote(wordCount(extractedText), "word")}>
      <div className={useFieldBox()}>
        <p>The stored text of the source (OCR or a transcript). Only admins see it. The Zotero sync never changes it.</p>
        <TextEditor
          label="Stored text"
          links={false}
          value={extractedText}
          rows={20}
          onChange={(value) => update((d) => ({ ...d, fields: { ...d.fields, extractedText: value } }))}
          hint={`${extractedText.length} of ${SOURCE_TEXT_MAX} characters. Leave it empty for no text.`}
        />
      </div>
    </Section>
  );
}

/**
 * The source editor, in the record shell (HSA-527). The list card lists the facts the source
 * supports, by record kind (HSA-537). The panel holds the source's facts, its creators, its
 * contents in order, its rights, its private text as the largest card, then the page text, the
 * notes and the sources.
 */
export function SourceEditor(props: EditorPageProps<SourceEditData>) {
  const { data } = props;
  return (
    <RecordEditor
      kind="source"
      {...props}
      build={(rev, base, work) => buildSourceEdits(data.id, rev, data.linked, base, withShownSlug(base, work, isAlbum(data, work.fields)), data.newWorkKindId)}
      head={{
        ...cardHead(data),
        tone: "facts",
        aboutNote: "creators, contents, rights, text",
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
          <PageTextCard {...sections} noun="source" />
          <NotesCard {...sections} />
          <SourcesCard {...sections} noun="source" />
          <FactsSection data={data} record="source">
            <FactList label="Cited by" items={data.citedBy} empty="No record cites this source." />
          </FactsSection>
        </>
      )}
    </RecordEditor>
  );
}
