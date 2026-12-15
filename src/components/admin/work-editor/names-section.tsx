"use client";

import { ListButton, SelectField, Section, TextField } from "@/components/admin/record-editor/controls";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { useSavedDraft, useValueChanges } from "@/components/admin/record-editor/record-editor";
import { moveItem } from "@/lib/order/move-item";
import { useAddedRows } from "@/components/admin/ui/added-rows";
import { countNote } from "@/lib/data/wording/record-groups";
import { savedQuotedNames } from "@/lib/data/labels/item-label";
import type { NameMark } from "@/lib/works/edit-types";
import type { EditorProps } from "./editor-props";

const MARKS: Array<[NameMark, string]> = [
  ["shown", "Shown on the page"],
  ["search", "Search only"],
  ["spelling", "Match spelling (private)"],
];

/** One list of the work's other names, in order. Each name says how it is used (item 142), and each row is called by its name (HSA-538). */
export function NamesSection({ draft, update }: EditorProps) {
  const change = (index: number, patch: Partial<(typeof draft.names)[number]>) =>
    update((d) => ({ ...d, names: d.names.map((name, at) => (at === index ? { ...name, ...patch } : name)) }));
  const changes = useValueChanges(draft, (d) => d.names, (index) => `name-${index}`);
  const savedNames = useSavedDraft<typeof draft>()?.names;
  // Which rows this draft added, by row, not by place: only they get Cancel and × (HSA-555).
  const added = useAddedRows(draft.names.length, savedNames);
  const move = (from: number, to: number) => {
    added.move(from, to);
    update((d) => ({ ...d, names: moveItem(d.names, from, to) }));
  };
  const remove = (index: number) => {
    added.remove(index);
    update((d) => ({ ...d, names: d.names.filter((_, at) => at !== index) }));
  };
  // Each row by its saved spelling, so its label holds still while it is typed (HSA-541).
  const saved = savedNames?.map((name) => name.text) ?? [];
  const names = savedQuotedNames(
    draft.names.map((name) => name.text),
    saved,
    "name",
  );
  return (
    <Section id="names" title="Other names" note={countNote(draft.names.length, "name")}>
      <p>A name is shown on the page, found by search only, or kept as a private match spelling for paste and import.</p>
      <RowList label="Other names" onReorder={move} changes={changes}>
        {draft.names.map((name, index) => (
          // A name has no key of its own: its place in the list is its key.
          <ListRow
            key={index}
            rowKey={`name-${index}`}
            name={names[index]}
            index={index}
            count={draft.names.length}
            onMove={(to) => move(index, to)}
            onDelete={() => remove(index)}
            added={added.isAdded(index)}
          >
            <div className="min-w-48 flex-1">
              <TextField label={`Spelling of ${names[index]}`} value={name.text} onChange={(text) => change(index, { text })} />
            </div>
            <SelectField label={`Use of ${names[index]}`} value={name.mark} onChange={(mark) => change(index, { mark: mark as NameMark })} options={MARKS} />
          </ListRow>
        ))}
      </RowList>
      <ListButton label="Add a name" onClick={() => {
          added.add();
          update((d) => ({ ...d, names: [...d.names, { text: "", mark: "shown" }] }));
        }} />
    </Section>
  );
}
