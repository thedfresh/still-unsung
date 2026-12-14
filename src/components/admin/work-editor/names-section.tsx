"use client";

import { ListButton, SelectField, Section, TextField } from "@/components/admin/record-editor/controls";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { moveItem } from "@/lib/order/move-item";
import { namesPart, summaryWords } from "@/lib/data/wording/record-groups";
import type { NameMark } from "@/lib/works/edit-types";
import type { EditorProps } from "./editor-props";

const MARKS: Array<[NameMark, string]> = [
  ["shown", "Shown on the page"],
  ["search", "Search only"],
  ["spelling", "Match spelling (private)"],
];

/** One list of the work's other names, in order. Each name says how it is used (item 142). */
export function NamesSection({ draft, update }: EditorProps) {
  const change = (index: number, patch: Partial<(typeof draft.names)[number]>) =>
    update((d) => ({ ...d, names: d.names.map((name, at) => (at === index ? { ...name, ...patch } : name)) }));
  const move = (from: number, to: number) => update((d) => ({ ...d, names: moveItem(d.names, from, to) }));
  return (
    <Section id="names" title="Other names" summary={summaryWords([namesPart("Names", draft.names.map((name) => name.text), 3)])} changes={["names"]}>
      <p>A name is shown on the page, found by search only, or kept as a private match spelling for paste and import.</p>
      <RowList label="Other names" onReorder={move}>
        {draft.names.map((name, index) => (
          // A name has no key of its own: its place in the list is its key.
          <ListRow
            key={index}
            rowKey={`name-${index}`}
            name={`name ${index + 1}`}
            index={index}
            count={draft.names.length}
            onMove={(to) => move(index, to)}
            onDelete={() => update((d) => ({ ...d, names: d.names.filter((_, at) => at !== index) }))}
          >
            <div className="min-w-48 flex-1">
              <TextField label={`Name ${index + 1}`} value={name.text} onChange={(text) => change(index, { text })} />
            </div>
            <SelectField label={`Use of name ${index + 1}`} value={name.mark} onChange={(mark) => change(index, { mark: mark as NameMark })} options={MARKS} />
          </ListRow>
        ))}
      </RowList>
      <ListButton label="Add a name" onClick={() => update((d) => ({ ...d, names: [...d.names, { text: "", mark: "shown" }] }))} />
    </Section>
  );
}
