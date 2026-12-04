"use client";

import { AddRow, CARD, choiceOptions, patchRow, RemoveRow, SelectField, Section, TextField, type Update } from "@/components/admin/record-editor/controls";
import { RecordEditor, type RecordEditorProps } from "@/components/admin/record-editor/record-editor";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { RecordPicker } from "@/components/admin/record-picker";
import { TextLink } from "@/components/admin/ui/components";
import type { PlaceDraft, PlaceEditData, PlaceNameRow } from "@/lib/places/edit-types";
import { buildPlaceEdits } from "@/lib/places/place-edits";

interface Props {
  draft: PlaceDraft;
  update: Update<PlaceDraft>;
  data: PlaceEditData;
}

function Basics({ draft, update, data }: Props) {
  return (
    <Section id="fields" title="The place">
      <div className={CARD}>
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
        />
        <p className="text-small text-muted">A place cannot sit inside itself, or inside a place that is inside it. The save refuses a loop.</p>
      </div>
    </Section>
  );
}

function NameCard({ row, index, used, update }: { row: PlaceNameRow; index: number; used: number; update: Update<PlaceDraft> }) {
  const set = (patch: Partial<PlaceNameRow>) => update((d) => ({ ...d, names: patchRow(d.names, row.key, patch) }));
  return (
    <li className={CARD}>
      <TextField
        label={`Name ${index + 1}`}
        value={row.name}
        onChange={(name) => set({ name })}
        hint={row.id === null ? "A new name is the latest name." : used > 0 ? `${used} ${used === 1 ? "show uses" : "shows use"} this name, so it cannot be removed.` : undefined}
      />
      <RemoveRow list="names" rowKey={row.key} label={`Remove name ${index + 1}`} update={update} />
    </li>
  );
}

/** The names in order, oldest first. The last name is the latest: a new show at the place takes it. */
function Names({ draft, update, data }: Props) {
  const shown = draft.names.filter((n) => !n.removed);
  const next = Math.max(0, ...draft.names.map((n) => n.position)) + 1;
  const used = new Map(data.namesUsed.map((n) => [n.nameId, n.shows]));
  return (
    <Section id="names" title="Names">
      <p>The names are in order, oldest first. The last name is the latest. A new show at the place takes the latest name.</p>
      <ul className="flex flex-col gap-3">
        {shown.map((row, index) => (
          <NameCard key={row.key} row={row} index={index} used={used.get(row.id ?? -1) ?? 0} update={update} />
        ))}
      </ul>
      <AddRow list="names" label="Add a name" update={update} row={{ name: "", position: next }} />
    </Section>
  );
}

/** The place editor. */
export function PlaceEditor(props: RecordEditorProps<PlaceEditData>) {
  const { data } = props;
  return (
    <RecordEditor kind="place" {...props} build={(rev, base, work) => buildPlaceEdits(data.id, rev, base, work)}>
      {(sections) => (
        <>
          <Basics {...sections} />
          <Names {...sections} />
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
