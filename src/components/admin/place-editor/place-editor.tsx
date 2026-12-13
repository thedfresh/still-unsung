"use client";

import { AddRow, choiceOptions, dropRow, patchRow, SelectField, Section, SlugField, TextField, useFieldBox, type Update } from "@/components/admin/record-editor/controls";
import { RecordEditor, type RecordEditorProps } from "@/components/admin/record-editor/record-editor";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { RecordCiteMark, WholeRecordCite } from "@/components/admin/record-editor/record-cite";
import { PANEL_JUMP, PanelSections } from "@/components/admin/record-editor/panel-sections";
import type { JumpSection } from "@/components/admin/record-editor/record-frame";
import { useContext, useRef, type ReactNode } from "react";
import type { CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { nameSummaryWords, privatePillWords, shownHereWords } from "@/lib/data/wording";
import { citationEdits, noteEdits } from "@/lib/records/panel-edits";
import type { Choice } from "@/lib/records/edit-types";
import { NoteCard } from "@/components/admin/record-editor/panel-text";
import { SaveRefusal } from "@/components/admin/record-editor/row-more";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { RecordPicker } from "@/components/admin/record-picker";
import { NEW_RECORD_ID, typedName } from "@/lib/records/new-records";
import { TextLink } from "@/components/admin/ui/components";
import { nameInUseWords, nameYearsText } from "@/lib/data/wording/places";
import { moveKept } from "@/lib/order/move-item";
import type { PlaceDraft, PlaceEditData, PlaceNameRow, PlaceNameUse } from "@/lib/places/edit-types";
import { keptPlaceDraft } from "@/lib/places/kept-draft";
import { buildPlaceEdits } from "@/lib/places/place-edits";
import { showsListHref } from "@/lib/record-links";
import type { CitationRow, NoteRow } from "@/lib/records/edit-types";

/** Move a name among the names that stay; a removed name keeps its place at the end of the list. */
const moveName = (d: PlaceDraft, from: number, to: number): PlaceDraft => ({ ...d, names: moveKept(d.names, from, to) });

interface Props {
  draft: PlaceDraft;
  update: Update<PlaceDraft>;
  data: PlaceEditData;
}

function Basics({ draft, update, data }: Props) {
  return (
    <Section id="fields" title="The place">
      <div className={useFieldBox()}>
        <WholeRecordCite noun="place" draft={draft} update={update} />
        <SlugField value={draft.fields.slug ?? ""} onChange={(slug) => update((d) => ({ ...d, fields: { ...d.fields, slug } }))} />
        <SelectField
          label="Kind"
          value={draft.fields.placeKindId}
          onChange={(placeKindId) => update((d) => ({ ...d, fields: { ...d.fields, placeKindId } }))}
          options={[["", "No kind"], ...choiceOptions(data.kindChoices)]}
        />
        <RecordPicker
          kind="place"
          label="Inside"
          emptyText="No place above this one"
          value={draft.parentId === null ? null : { id: draft.parentId, label: draft.parentLabel }}
          onChange={(choice) =>
            update((d) => ({
              ...d,
              parentId: choice?.id ?? null,
              parentLabel: choice?.label ?? "",
            }))
          }
          onNew={(name) => update((d) => ({ ...d, parentId: NEW_RECORD_ID, parentLabel: typedName(name) }))}
        />
        {data.chain.length > 0 ? <p className="text-small">Chain: {[data.name, ...data.chain].join(" › ")}</p> : null}
        <p className="text-small text-muted">A place cannot sit inside itself, or inside a place that is inside it. The save refuses a loop.</p>
      </div>
    </Section>
  );
}

/** The notes and the citations of one name: a name is its own record. */
interface NameParts {
  notes: NoteRow[];
  citations: CitationRow[];
}

/** A name's own notes and citations. A new name has no record yet, so it gets them after its save. */
function NameDetails({ row, index, update }: { row: PlaceNameRow; index: number; update: Update<PlaceDraft> }) {
  if (row.id === null) return <p className="text-small text-muted">Save the new name first. Then add its note or cite a source.</p>;
  /** The draft of the one name, so the shared note and citation cards work on it as on a record. */
  const part: Update<NameParts> = (change) =>
    update((d) => ({
      ...d,
      names: d.names.map((n) => (n.key === row.key ? { ...n, ...change({ notes: n.notes, citations: n.citations }) } : n)),
    }));
  const notes = row.notes.filter((n) => !n.removed);
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-small font-semibold">
        Notes of name {index + 1} ({notes.length})
      </h3>
      <RowList label={`Notes of name ${index + 1}`}>
        {notes.map((note, i) => (
          <NoteCard key={note.key} row={note} index={i} count={notes.length} update={part} />
        ))}
      </RowList>
      <AddRow
        list="notes"
        label={`Add a note to name ${index + 1}`}
        update={part}
        row={{
          attachmentId: null,
          body: "",
          publicMark: false,
          alsoAttachedTo: 0,
        }}
      />
    </div>
  );
}

interface CardProps {
  row: PlaceNameRow;
  index: number;
  count: number;
  use: PlaceNameUse | undefined;
  update: Update<PlaceDraft>;
}

function NameCard({ row, index, count, use, update }: CardProps) {
  const set = (patch: Partial<PlaceNameRow>) => update((d) => ({ ...d, names: patchRow(d.names, row.key, patch) }));
  /** Move among the names that stay; a removed name keeps its place at the end of the list. */
  const move = (to: number) =>
    update((d) => moveName(d, index, to));
  /** Why the name stays: a show uses it, or its delete would take an outside ID or a mention. */
  const blocked = row.id !== null && use ? nameInUseWords(row.name, use) : null;
  const latest = index === count - 1;
  const refusal = useContext(SaveRefusal);
  const found: string[] = [];
  noteEdits(row.id ?? 0, { notes: [] }, row, found);
  citationEdits(row.id ?? 0, { citations: [] }, row, found);
  const cite = useRef<CiteMarkHandle>(null);
  return (
    <ListRow
      rowKey={row.key}
      name={`name ${index + 1}`}
      index={index}
      count={count}
      onMove={move}
      onDelete={() => update((d) => ({ ...d, names: dropRow(d.names, row.key) }))}
      // A new name has no record to cite until its save.
      onCite={row.id === null ? undefined : () => cite.current?.cite()}
      blocked={blocked}
      summary={nameSummaryWords({
        notes: row.notes.filter((n) => !n.removed).length,
        citations: row.citations.filter((c) => !c.removed).length,
      })}
      refused={found.length > 0 && refusal !== ""}
      details={<NameDetails row={row} index={index} update={update} />}
    >
      <div className="min-w-48 flex-1">
        <TextField
          label={`Name ${index + 1}`}
          value={row.name}
          onChange={(name) => set({ name })}
          hint={row.id === null ? "A new name is added after the latest name." : undefined}
        />
      </div>
      <RecordCiteMark
        handle={cite}
        name={`name ${index + 1}`}
        rows={row.id === null ? undefined : row.citations}
        change={(edit) => update((d) => ({ ...d, names: d.names.map((n) => (n.key === row.key ? { ...n, citations: edit(n.citations) } : n)) }))}
      />
      <p className="min-w-0 max-w-full pb-2 text-small">
        {row.id === null ? null : nameYearsText(use ?? { shows: 0, unnamed: 0, firstYear: null, lastYear: null })}{" "}
        {latest ? <strong>Latest name: the default for new shows.</strong> : null}
      </p>
    </ListRow>
  );
}

/** The names in order, oldest first. The last name is the latest: a new show at the place takes it. */
function Names({ draft, update, data }: Props) {
  const shown = draft.names.filter((n) => !n.removed);
  const next = Math.max(0, ...draft.names.map((n) => n.position)) + 1;
  const used = new Map(data.namesUsed.map((n) => [n.nameId, n]));
  return (
    <Section id="names" title="Names">
      <p>The names are in order, oldest first. The last name is the latest. A new show at the place takes the latest name. When a name was in use comes from the shows.</p>
      <RowList
        onReorder={(from, to) =>
          update((d) => moveName(d, from, to))
        }
      >
        {shown.map((row, index) => (
          <NameCard key={row.key} row={row} index={index} count={shown.length} use={used.get(row.id ?? -1)} update={update} />
        ))}
      </RowList>
      <AddRow list="names" label="Add a name" update={update} row={{ name: "", position: next, notes: [], citations: [] }} />
    </Section>
  );
}

/** Each stored name with its shows, and the list where ticked shows switch to another name. */
function ShowsByName({ draft, data }: { draft: PlaceDraft; data: PlaceEditData }) {
  const used = new Map(data.namesUsed.map((n) => [n.nameId, n.shows]));
  const stored = draft.names.filter((n) => n.id !== null);
  return (
    <Section id="shows-by-name" title="Shows here, by name">
      <ul className="flex flex-col gap-2">
        {stored.map((row) => (
          <li key={row.key}>
            <TextLink
              href={showsListHref({
                place: data.id,
                direct: true,
                placeName: row.id as number,
              })}
            >
              {row.name}: {used.get(row.id as number) ?? 0} {used.get(row.id as number) === 1 ? "show" : "shows"}
            </TextLink>
          </li>
        ))}
      </ul>
      <p className="text-small text-muted">Open a list to tick shows and switch them to another name of this place. Each show keeps its place.</p>
    </Section>
  );
}

/** The jump bar of the place editor, in the order of its cards. */
export const PLACE_SECTIONS: JumpSection[] = [
  { id: "fields", label: "The place" },
  { id: "names", label: "Names" },
  { id: "shows-by-name", label: "Shows here, by name" },
  ...PANEL_JUMP,
];

const linkOf = (place: Choice | null) => (place ? { href: `/admin/places/${place.id}`, label: place.label } : null);

/** The place editor, in the record frame (HSA-449). */
export function PlaceEditor({ merged, ...props }: RecordEditorProps<PlaceEditData> & { merged?: ReactNode }) {
  const { data } = props;
  return (
    <RecordEditor
      kind="place"
      {...props}
      kept={keptPlaceDraft(props.kept)}
      citationsOf={(draft) => [...draft.citations, ...draft.names.flatMap((row) => row.citations)]}
      build={(rev, base, work) => buildPlaceEdits(data.id, rev, base, work, data.namesUsed)}
      head={{
        kind: "Place",
        name: data.name,
        pills: [...privatePillWords(data.draft.fields.publicMark), shownHereWords(data.showCount)],
        type: "Place",
        noun: "place",
        listPath: "/admin/places",
        id: data.id,
        navLabel: "Places in the places list's order",
        navNoun: "place",
        previous: linkOf(data.neighbours.previous),
        next: linkOf(data.neighbours.next),
        publicHref: data.publicHref,
        sections: PLACE_SECTIONS,
        recent: props.recent,
        merged,
      }}
    >
      {(sections) => (
        <>
          <Basics {...sections} />
          <Names {...sections} />
          <ShowsByName draft={sections.draft} data={data} />
          <PanelSections {...sections} />
          <FactsSection data={data} record="place">
            <FactList label="Places above this one" items={data.chain} empty="No place above this one." />
            <FactList label="Places inside this one" items={data.inside} empty="No place is inside this one." />
            <p>
              <TextLink href={data.showsHref}>
                {data.showCount} {data.showCount === 1 ? "show" : "shows"} here and inside, open the list
              </TextLink>
            </p>
            <p>
              <TextLink href={data.directHref}>
                {data.directCount} {data.directCount === 1 ? "show" : "shows"} attached here, open the list
              </TextLink>
            </p>
          </FactsSection>
        </>
      )}
    </RecordEditor>
  );
}
