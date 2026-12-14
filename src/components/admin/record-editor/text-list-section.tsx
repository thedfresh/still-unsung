"use client";

import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { moveItem } from "@/lib/order/move-item";
import { namesPart, summaryWords } from "@/lib/data/wording/record-groups";
import { ListButton, Section, TextField, type Update } from "./controls";

/** The record's other names, for an editor whose draft has `otherNames` (a person, a source). */
export function OtherNamesSection<D extends { otherNames: string[] }>({ draft, update }: { draft: D; update: Update<D> }) {
  return <TextListSection id="names" title="Other names" noun="other name" items={draft.otherNames} changes={["otherNames"]} onChange={(otherNames) => update((d) => ({ ...d, otherNames }))} />;
}

/**
 * A list of plain texts in order, one box each, in the one row pattern (HSA-511): drag, Alt+↑/↓
 * and the ⋯ menu move a text, the menu deletes it. `noun` is the singular ("other name").
 */
export function TextListSection({ id, title, noun, items, changes, onChange }: { id: string; title: string; noun: string; items: string[]; changes?: readonly string[]; onChange: (items: string[]) => void }) {
  const move = (from: number, to: number) => onChange(moveItem(items, from, to));
  return (
    <Section id={id} title={title} summary={summaryWords([namesPart("Names", items, 3)])} changes={changes}>
      <RowList label={title} onReorder={move}>
        {items.map((item, index) => (
          // A text has no key of its own: its place in the list is its key.
          <ListRow key={index} rowKey={`${id}-${index}`} name={`${noun} ${index + 1}`} index={index} count={items.length} onMove={(to) => move(index, to)} onDelete={() => onChange(items.filter((_, at) => at !== index))}>
            <div className="min-w-48 flex-1">
              <TextField label={`${noun[0].toUpperCase()}${noun.slice(1)} ${index + 1}`} value={item} onChange={(text) => onChange(items.map((old, at) => (at === index ? text : old)))} />
            </div>
          </ListRow>
        ))}
      </RowList>
      <ListButton label={`Add an ${noun}`} onClick={() => onChange([...items, ""])} />
    </Section>
  );
}
