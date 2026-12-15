"use client";

import { choiceOptions, SelectField, Section, SlugField, useFieldBox, type Update } from "@/components/admin/record-editor/controls";
import { RecordEditor, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { SourcesCard } from "@/components/admin/record-editor/panel-links";
import { NotesCard, PageTextCard } from "@/components/admin/record-editor/panel-text";
import { GroupedList } from "@/components/admin/record-editor/role-list";
import { CardRow } from "@/components/admin/ui/record-shell";
import { RecordPicker } from "@/components/admin/record-picker";
import { TextLink } from "@/components/admin/ui/components";
import { privatePillWords } from "@/lib/data/wording";
import { NEW_RECORD_ID, typedName } from "@/lib/records/new-records";
import type { PlaceDraft, PlaceEditData } from "@/lib/places/edit-types";
import { keptPlaceDraft } from "@/lib/places/kept-draft";
import { buildPlaceEdits } from "@/lib/places/place-edits";
import { showsListHref } from "@/lib/record-links";
import { NamesCard } from "./names-card";

interface Props {
  draft: PlaceDraft;
  update: Update<PlaceDraft>;
  data: PlaceEditData;
}

/** The place's own facts: its address, its kind and the place it sits inside. */
function Basics({ draft, update, data }: Props) {
  return (
    <Section id="fields" title="The place" half>
      <div className={useFieldBox()}>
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
          onChange={(choice) => update((d) => ({ ...d, parentId: choice?.id ?? null, parentLabel: choice?.label ?? "" }))}
          onNew={(name) => update((d) => ({ ...d, parentId: NEW_RECORD_ID, parentLabel: typedName(name) }))}
        />
        {data.chain.length > 0 ? <p className="text-small">Chain: {[data.name, ...data.chain].join(" › ")}</p> : null}
        <p className="text-small text-muted">A place cannot sit inside itself, or inside a place that is inside it. The save refuses a loop.</p>
      </div>
    </Section>
  );
}

/** Each stored name with its shows, and the list where ticked shows switch to another name. */
function ShowsByName({ draft, data }: { draft: PlaceDraft; data: PlaceEditData }) {
  const used = new Map(data.namesUsed.map((n) => [n.nameId, n.shows]));
  const stored = draft.names.filter((n) => n.id !== null);
  return (
    <Section id="shows-by-name" title="Shows here, by name" kind="played" half>
      <ul className="flex flex-col gap-2">
        {stored.map((row) => (
          <li key={row.key}>
            <TextLink href={showsListHref({ place: data.id, direct: true, placeName: row.id as number })}>
              {row.name}: {used.get(row.id as number) ?? 0} {used.get(row.id as number) === 1 ? "show" : "shows"}
            </TextLink>
          </li>
        ))}
      </ul>
      <p className="text-small text-muted">Open a list to tick shows and switch them to another name of this place. Each show keeps its place.</p>
    </Section>
  );
}

/**
 * The place editor, in the record shell (HSA-527). The list card says where the place is and how
 * many shows Hunter played there, and lists every show here and the places inside (HSA-537). The
 * panel opens with the names in the order they show, then the place's facts, the shows by name,
 * the page text, the notes and the sources.
 */
export function PlaceEditor(props: EditorPageProps<PlaceEditData>) {
  const { data } = props;
  return (
    <RecordEditor
      kind="place"
      {...props}
      kept={keptPlaceDraft(props.kept)}
      citationsOf={(draft) => [...draft.citations, ...draft.names.flatMap((row) => row.citations)]}
      build={(rev, base, work) => buildPlaceEdits(data.id, rev, base, work, data.namesUsed)}
      head={{
        kind: data.card.kind,
        name: data.name,
        pills: [...privatePillWords(data.draft.fields.publicMark), data.card.line],
        list: <GroupedList groups={data.card.groups} />,
        tone: "facts",
        aboutNote: "names, page text, sources",
        type: "Place",
        noun: "place",
        listPath: "/admin/places",
        navNoun: "place",
      }}
    >
      {(sections) => (
        <>
          <NamesCard {...sections} />
          <CardRow>
            <Basics {...sections} />
            <ShowsByName draft={sections.draft} data={data} />
          </CardRow>
          <PageTextCard {...sections} noun="place" />
          <CardRow>
            <NotesCard {...sections} />
            <SourcesCard {...sections} noun="place" />
          </CardRow>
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
